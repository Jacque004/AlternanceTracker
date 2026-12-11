import { format } from 'date-fns';
import { supabase, isInvalidRefreshTokenError } from '../lib/supabase';
import { notificationService } from './notificationService';
import { normalizeJobOfferUrl } from '../utils/jobOfferUrl';
import {
  Application,
  ApplicationEvent,
  ApplicationListParams,
  ApplicationsResult,
  DashboardStatistics,
  UserCV,
  CVContent,
  GeneratedLetter,
  CVAnalysis,
  JobMetadataFromUrl,
  InterviewPrep,
} from '../types';
import { isSupabaseSchemaError } from '../utils/supabaseSchema';
import { normalizeApplicationStatus } from '../utils/applicationStatus';
import { weekStartIso } from '../utils/weeklyEffort';
import { loadRhythmConfig, loadShareIdentity } from '../utils/rhythmCalendar';

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary);
}

/** Photo du profil pour le droit à la portabilité. Une URL Google n’est pas retéléchargée. */
async function exportAvatar(avatarUrl: unknown): Promise<Record<string, unknown> | null> {
  if (typeof avatarUrl !== 'string' || avatarUrl.trim() === '') return null;
  const value = avatarUrl.trim();
  if (/^https?:\/\//i.test(value)) {
    return {
      source: 'url',
      url: value,
      note: 'Photo hébergée par le fournisseur de connexion. Le fichier n’est pas recopié dans cet export.',
    };
  }
  const { data, error } = await supabase.storage.from('avatars').download(value);
  if (error || !data) {
    return { source: 'storage', path: value, error: error?.message ?? 'Fichier introuvable' };
  }
  const bytes = new Uint8Array(await data.arrayBuffer());
  return {
    source: 'storage',
    path: value,
    contentType: data.type || 'application/octet-stream',
    base64: bytesToBase64(bytes),
  };
}
import { normalizeCvthequeResult, type CvthequeResult } from '../utils/cvthequeVisibility';

/** JWT session pour appeler les Edge Functions protégées (pas la clé anon en Bearer). */
async function getUserAccessTokenForEdgeFunctions(): Promise<string> {
  let session = (await supabase.auth.getSession()).data.session;

  const accessStillValid =
    !!session?.access_token &&
    (!session.expires_at || session.expires_at * 1000 > Date.now() + 30_000);

  if (!accessStillValid) {
    const { data: refreshed, error } = await supabase.auth.refreshSession();
    if (error) {
      if (isInvalidRefreshTokenError(error)) {
        await supabase.auth.signOut({ scope: 'local' });
        throw new Error('Session expirée. Reconnectez-vous pour continuer.');
      }
      throw new Error('Vous devez être connecté pour utiliser cette fonctionnalité.');
    }
    session = refreshed.session ?? null;
  }

  if (!session?.access_token) {
    throw new Error('Vous devez être connecté pour utiliser cette fonctionnalité.');
  }
  return session.access_token;
}

function mapRowToApplication(row: any): Application {
  return {
    id: row.id,
    companyName: row.company_name,
    position: row.position,
    status: normalizeApplicationStatus(row.status),
    applicationDate: row.application_date,
    responseDate: row.response_date,
    notes: row.notes,
    location: row.location,
    salaryRange: row.salary_range,
    jobUrl: row.job_url,
    jobOfferId: row.job_offer_id ?? null,
    interviewDate: row.interview_date,
    interviewTime: row.interview_time,
    interviewPlace: row.interview_place,
    lastRelanceAt: row.last_relance_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// Fonction helper pour s'assurer que le profil utilisateur existe
// Utilise une fonction SQL avec SECURITY DEFINER pour contourner RLS
const ensureUserProfile = async (_userId: string, _email: string): Promise<void> => {
  // Appeler la fonction SQL qui contourne RLS
  const { error } = await supabase.rpc('ensure_user_profile');

  if (error) {
    console.error('Erreur lors de la création du profil utilisateur:', error);
    // Si l'erreur est "duplicate key" ou "already exists", ignorer
    if (error.code !== '23505' && !error.message.includes('already exists')) {
      throw new Error(`Impossible de créer le profil utilisateur: ${error.message}`);
    }
  }
};

export const applicationService = {
  getAll: async (params?: ApplicationListParams | string): Promise<ApplicationsResult> => {
    const p: ApplicationListParams | undefined =
      typeof params === 'string' ? { status: params || undefined } : params;

    const page = p?.page ?? 1;
    const pageSize = p?.pageSize ?? 0;
    const usePagination = pageSize > 0;

    let query = supabase.from('applications').select(usePagination ? '*' : '*', { count: usePagination ? 'exact' : undefined });

    if (p?.status) query = query.eq('status', p.status);

    if (p?.search && p.search.trim()) {
      const safe = p.search.trim().replace(/,/g, ' ').replace(/\*/g, '');
      const term = `*${safe}*`;
      query = query.or(
        `company_name.ilike.${term},position.ilike.${term},notes.ilike.${term}`
      );
    }
    if (p?.dateFrom) query = query.gte('application_date', p.dateFrom);
    if (p?.dateTo) query = query.lte('application_date', p.dateTo);

    const sortBy = p?.sortBy || 'created_at';
    const sortCol =
      sortBy === 'company_name'
        ? 'company_name'
        : sortBy === 'application_date'
          ? 'application_date'
          : sortBy === 'status'
            ? 'status'
            : 'created_at';
    const ascending = p?.sortOrder === 'asc';
    query = query.order(sortCol, { ascending, nullsFirst: false });

    if (usePagination) {
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      query = query.range(from, to);
    }

    const { data, error, count } = await query;
    if (error) throw error;
    const list = (data || []).map(mapRowToApplication);
    const total = usePagination ? (count ?? list.length) : list.length;
    return { data: list, total };
  },

  /** Nombre de candidatures dans les statuts donnés, sans télécharger les lignes. */
  countByStatuses: async (statuses: string[]): Promise<number> => {
    if (statuses.length === 0) return 0;

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error('User not authenticated');

    const { count, error } = await supabase
      .from('applications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .in('status', statuses);

    if (error) throw error;
    return count ?? 0;
  },

  /**
   * Récupère toutes les candidatures correspondant aux filtres/tri (pagination interne).
   * Utile pour export CSV/PDF au-delà de la limite d’une seule requête PostgREST.
   */
  getAllMatchingUnpaginated: async (
    params?: Omit<ApplicationListParams, 'page' | 'pageSize'>
  ): Promise<Application[]> => {
    const pageSize = 500;
    let page = 1;
    const acc: Application[] = [];
    const maxPages = 400;
    for (;;) {
      const { data, total } = await applicationService.getAll({ ...params, page, pageSize });
      acc.push(...data);
      if (data.length < pageSize || acc.length >= total || page >= maxPages) break;
      page += 1;
    }
    return acc;
  },

  getById: async (id: number): Promise<Application> => {
    const { data, error } = await supabase
      .from('applications')
      .select('*')
      .eq('id', id)
      .single();

    if (error) throw error;

    return mapRowToApplication(data);
  },

  create: async (data: Partial<Application>): Promise<Application> => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) throw new Error('User not authenticated');

    // Vérifier et créer le profil utilisateur si nécessaire
    await ensureUserProfile(user.id, user.email ?? '');

    const row: Record<string, unknown> = {
      user_id: user.id,
      company_name: data.companyName,
      position: data.position,
      status: data.status || 'pending',
      application_date: data.applicationDate || null,
      response_date: data.responseDate || null,
      notes: data.notes || null,
      location: data.location || null,
      salary_range: data.salaryRange || null,
      job_url: data.jobUrl || null,
      interview_date: data.interviewDate || null,
      interview_time: data.interviewTime || null,
      interview_place: data.interviewPlace || null,
    };
    if (data.jobOfferId) row.job_offer_id = data.jobOfferId;

    const { data: result, error } = await supabase
      .from('applications')
      .insert(row)
      .select()
      .single();

    if (error) {
      console.error('Erreur lors de la création de la candidature:', error);
      throw new Error(error.message || 'Erreur lors de la création de la candidature');
    }

    const application = mapRowToApplication(result);

    try {
      await notificationService.createApplicationCreated(
        application.companyName,
        application.position,
        application.id
      );
    } catch (notifErr) {
      console.warn('Notification candidature non créée:', notifErr);
    }

    return application;
  },

  update: async (id: number, data: Partial<Application>): Promise<Application> => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) throw new Error('User not authenticated');

    // Vérifier et créer le profil utilisateur si nécessaire
    await ensureUserProfile(user.id, user.email ?? '');

    const updates: any = {};
    if (data.companyName !== undefined) updates.company_name = data.companyName;
    if (data.position !== undefined) updates.position = data.position;
    if (data.status !== undefined) updates.status = data.status;
    if (data.applicationDate !== undefined) updates.application_date = data.applicationDate;
    if (data.responseDate !== undefined) updates.response_date = data.responseDate;
    if (data.notes !== undefined) updates.notes = data.notes;
    if (data.location !== undefined) updates.location = data.location;
    if (data.salaryRange !== undefined) updates.salary_range = data.salaryRange;
    if (data.jobUrl !== undefined) updates.job_url = data.jobUrl;
    if (data.interviewDate !== undefined) updates.interview_date = data.interviewDate || null;
    if (data.interviewTime !== undefined) updates.interview_time = data.interviewTime || null;
    if (data.interviewPlace !== undefined) updates.interview_place = data.interviewPlace || null;
    if (data.lastRelanceAt !== undefined) updates.last_relance_at = data.lastRelanceAt;

    const { data: result, error } = await supabase
      .from('applications')
      .update(updates)
      .eq('id', id)
      .eq('user_id', user.id) // Vérifier que la candidature appartient à l'utilisateur
      .select()
      .single();

    if (error) {
      console.error('Erreur lors de la mise à jour:', error);
      throw new Error(error.message || 'Erreur lors de la mise à jour de la candidature');
    }

    if (!result) {
      throw new Error('Candidature non trouvée ou vous n\'avez pas les permissions');
    }

    return mapRowToApplication(result);
  },

  /** Marquer une candidature comme relancée (met à jour last_relance_at) */
  markRelance: async (id: number): Promise<Application> => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error('User not authenticated');
    const { data: result, error } = await supabase
      .from('applications')
      .update({ last_relance_at: new Date().toISOString(), status: 'followed_up' })
      .eq('id', id)
      .eq('user_id', user.id)
      .select()
      .single();
    if (error) throw new Error(error.message || 'Erreur lors de la mise à jour');
    if (!result) throw new Error('Candidature non trouvée');
    return mapRowToApplication(result);
  },

  getEvents: async (applicationId: number): Promise<ApplicationEvent[]> => {
    const { data, error } = await supabase
      .from('application_events')
      .select('*')
      .eq('application_id', applicationId)
      .order('created_at', { ascending: false })
      .limit(80);

    if (error) {
      if (isSupabaseSchemaError(error)) return [];
      throw error;
    }

    return (data || []).map((row: Record<string, unknown>) => ({
      id: String(row.id),
      applicationId: Number(row.application_id),
      userId: String(row.user_id),
      eventType: row.event_type as ApplicationEvent['eventType'],
      fromStatus: (row.from_status as string | null) ?? null,
      toStatus: (row.to_status as string | null) ?? null,
      summary: String(row.summary ?? ''),
      metadata: (row.metadata as Record<string, unknown>) || {},
      createdAt: String(row.created_at ?? ''),
    }));
  },

  delete: async (id: number): Promise<void> => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) throw new Error('User not authenticated');

    const { error } = await supabase
      .from('applications')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id); // Vérifier que la candidature appartient à l'utilisateur
    
    if (error) {
      console.error('Erreur lors de la suppression:', error);
      throw new Error(error.message || 'Erreur lors de la suppression de la candidature');
    }
  },
};

function asCount(value: unknown): number {
  const count = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(count) ? count : 0;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function mapDashboardStatistics(raw: unknown): DashboardStatistics {
  const row = asRecord(raw);
  const distribution = asRecord(row.statusDistribution);
  const statusDistribution: DashboardStatistics['statusDistribution'] = {};
  for (const [status, count] of Object.entries(distribution)) {
    statusDistribution[status] = asCount(count);
  }

  const monthlyData = Array.isArray(row.monthlyData)
    ? row.monthlyData.flatMap((item) => {
        const entry = asRecord(item);
        const month = typeof entry.month === 'string' ? entry.month : '';
        if (!month) return [];
        return [{ month, count: asCount(entry.count) }];
      })
    : [];

  return {
    total: asCount(row.total),
    statusDistribution,
    monthlyData,
    responseRate: asCount(row.responseRate),
    responded: asCount(row.responded),
    toApply: asCount(row.toApply),
    pending: asCount(row.pending),
    followedUp: asCount(row.followedUp),
    interview: asCount(row.interview),
    accepted: asCount(row.accepted),
    rejected: asCount(row.rejected),
    applicationsThisWeek: asCount(row.applicationsThisWeek),
    relancesThisWeek: asCount(row.relancesThisWeek),
    lettersThisWeek: asCount(row.lettersThisWeek),
  };
}

export const dashboardService = {
  getStatistics: async (): Promise<DashboardStatistics> => {
    const { data, error } = await supabase.rpc('dashboard_statistics', {
      p_week_start: weekStartIso(),
    });

    if (error) {
      const message = (error.message ?? '').toLowerCase();
      if (error.code === 'PGRST202' || message.includes('dashboard_statistics')) {
        throw new Error(
          'Les statistiques ne sont pas encore disponibles. Appliquez la migration dashboard_statistics dans Supabase.'
        );
      }
      throw error;
    }

    return mapDashboardStatistics(data);
  },

  getRecent: async (limit: number = 5): Promise<Application[]> => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) throw new Error('User not authenticated');

    const { data, error } = await supabase
      .from('applications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;

    return (data || []).map(mapRowToApplication);
  },

  /** Candidatures avec entretien à venir (pour rappels) */
  getUpcomingInterviews: async (limit: number = 20): Promise<Application[]> => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error('User not authenticated');
    const today = format(new Date(), 'yyyy-MM-dd');
    const { data, error } = await supabase
      .from('applications')
      .select('*')
      .eq('user_id', user.id)
      .eq('status', 'interview')
      .not('interview_date', 'is', null)
      .gte('interview_date', today)
      .order('interview_date', { ascending: true })
      .order('interview_time', { ascending: true, nullsFirst: false })
      .limit(limit);
    if (error) throw error;
    return (data || []).map(mapRowToApplication);
  },

  /** Entretiens passés (historique) */
  getPastInterviews: async (limit: number = 20): Promise<Application[]> => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error('User not authenticated');
    const today = format(new Date(), 'yyyy-MM-dd');
    const { data, error } = await supabase
      .from('applications')
      .select('*')
      .eq('user_id', user.id)
      .not('interview_date', 'is', null)
      .lt('interview_date', today)
      .order('interview_date', { ascending: false })
      .order('interview_time', { ascending: false, nullsFirst: true })
      .limit(limit);
    if (error) throw error;
    return (data || []).map(mapRowToApplication);
  },
};

export const aiService = {
  generateCoverLetter: async (data: {
    companyName: string;
    position: string;
    userInfo?: string;
    additionalContext?: string;
  }): Promise<string> => {
    const { data: result, error } = await supabase.functions.invoke('generate-cover-letter', {
      body: data,
    });

    if (error) {
      const res = (error as { context?: Response }).context;
      if (res instanceof Response) {
        const body = await res.json().catch(() => null);
        if (body && typeof (body as { error?: string }).error === 'string') {
          throw new Error((body as { error: string }).error);
        }
      }
      throw error;
    }
    const letter = (result as { coverLetter?: string; error?: string } | null)?.coverLetter;
    if (typeof letter !== 'string' || !letter.trim()) {
      const msg = (result as { error?: string })?.error || 'Réponse vide de la fonction lettre de motivation';
      throw new Error(msg);
    }
    return letter;
  },

  /** Analyse le CV et retourne des conseils ciblés pour une recherche d'alternance via Edge Function Supabase. */
  analyzeCVForAlternance: async (cvText: string): Promise<string> => {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, '') || '';
    const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error('Configuration Supabase manquante (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY).');
    }

    const accessToken = await getUserAccessTokenForEdgeFunctions();

    const url = `${supabaseUrl}/functions/v1/analyze-cv-alternance`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        apikey: supabaseAnonKey,
      },
      body: JSON.stringify({ cvText: cvText.trim() }),
    });

    const body = await res.json().catch(() => ({}));

    if (!res.ok) {
      const message = body?.error || body?.message || res.statusText || `Erreur ${res.status}`;
      throw new Error(message);
    }

    if (body?.error) throw new Error(body.error);
    const advice = body?.advice ?? '';
    if (!advice.trim()) {
      throw new Error('L’analyse n’a retourné aucun conseil. Réessayez ou collez plus de texte.');
    }
    return advice;
  },

  /** Analyse le CV pour la compatibilité ATS (score + conseils) via Edge Function Supabase. */
  analyzeCVForATS: async (cvText: string): Promise<{ score: number; tips: string[]; suggestedKeywords: string[] }> => {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, '') || '';
    const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error('Configuration Supabase manquante (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY).');
    }

    const accessToken = await getUserAccessTokenForEdgeFunctions();

    const url = `${supabaseUrl}/functions/v1/analyze-cv-ats`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        apikey: supabaseAnonKey,
      },
      body: JSON.stringify({ cvText: cvText.trim() }),
    });

    const body = await res.json().catch(() => ({}));

    if (!res.ok) {
      const message = body?.error || body?.message || res.statusText || `Erreur ${res.status}`;
      throw new Error(message);
    }

    if (body?.error) throw new Error(body.error);
    return {
      score: Math.min(100, Math.max(0, Number(body?.score) ?? 0)),
      tips: Array.isArray(body?.tips) ? body.tips : [],
      suggestedKeywords: Array.isArray(body?.suggestedKeywords) ? body.suggestedKeywords : [],
    };
  },

  /** Analyse une offre d'emploi (URL ou texte) et retourne des conseils pour candidater */
  analyzeJobOffer: async (params: {
    jobOfferUrl?: string;
    offerText?: string;
    focusResume?: boolean;
    focusCV?: boolean;
    focusLettre?: boolean;
    focusEntretien?: boolean;
  }): Promise<{ advice: string; offerText: string }> => {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, '') || '';
    const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error('Configuration Supabase manquante (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY)');
    }

    const accessToken = await getUserAccessTokenForEdgeFunctions();

    const url = `${supabaseUrl}/functions/v1/analyze-job-offer`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        apikey: supabaseAnonKey,
      },
      body: JSON.stringify({
        jobOfferUrl: params.jobOfferUrl?.trim() || undefined,
        offerText: params.offerText?.trim() || undefined,
        focusResume: params.focusResume,
        focusCV: params.focusCV,
        focusLettre: params.focusLettre,
        focusEntretien: params.focusEntretien,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = body?.error || body?.message || res.statusText || `Erreur ${res.status}`;
      throw new Error(message);
    }
    if (body?.error) throw new Error(body.error);
    const advice = body?.advice ?? '';
    if (!advice.trim()) {
      throw new Error('L’analyse n’a retourné aucun conseil. Réessayez ou collez plus de texte.');
    }
    const offerText = typeof body?.offerText === 'string' ? body.offerText.trim() : '';
    return { advice, offerText };
  },

  /** Simule les recherches CVthèque pour une offre et un CV. */
  simulateCvtheque: async (params: { offerText: string; cvText: string }): Promise<CvthequeResult> => {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, '') || '';
    const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error('Configuration Supabase manquante (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY).');
    }

    const accessToken = await getUserAccessTokenForEdgeFunctions();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 28_000);
    try {
      const res = await fetch(`${supabaseUrl}/functions/v1/simulate-cvtheque`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
          apikey: supabaseAnonKey,
        },
        body: JSON.stringify({
          offerText: params.offerText.trim(),
          cvText: params.cvText.trim(),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message = body?.error || body?.message || res.statusText || `Erreur ${res.status}`;
        throw new Error(message);
      }
      if (body?.error) throw new Error(body.error);
      try {
        return normalizeCvthequeResult(body);
      } catch (parseError) {
        throw new Error(
          parseError instanceof Error
            ? parseError.message
            : 'La réponse de l’IA est illisible. Relancez la simulation.',
        );
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error('La simulation a pris trop de temps. Réessayez dans un instant.');
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  },

  /**
   * Récupère entreprise / intitulé / extrait depuis l’URL d’une offre (Edge Function, JWT utilisateur).
   */
  fetchJobMetadataFromUrl: async (targetUrl: string): Promise<JobMetadataFromUrl> => {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, '') || '';
    const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error('Configuration Supabase manquante (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY)');
    }
    const canonicalUrl = normalizeJobOfferUrl(targetUrl);
    if (!canonicalUrl.startsWith('http://') && !canonicalUrl.startsWith('https://')) {
      throw new Error('URL invalide : une adresse https://… est attendue.');
    }
    const accessToken = await getUserAccessTokenForEdgeFunctions();
    const call = (token: string) =>
      fetch(`${supabaseUrl}/functions/v1/fetch-job-metadata`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          apikey: supabaseAnonKey,
        },
        body: JSON.stringify({ url: canonicalUrl }),
      });

    let res = await call(accessToken);
    if (res.status === 401) {
      const { data: refreshed, error } = await supabase.auth.refreshSession();
      if (error && isInvalidRefreshTokenError(error)) {
        await supabase.auth.signOut({ scope: 'local' });
        throw new Error('Session expirée. Reconnectez-vous pour continuer.');
      }
      const next = refreshed.session?.access_token;
      if (next) res = await call(next);
    }
    const rawText = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
    } catch {
      parsed = {};
    }
    if (!res.ok) {
      const fromJson =
        typeof parsed.error === 'string'
          ? parsed.error
          : typeof parsed.message === 'string'
            ? parsed.message
            : undefined;
      const fallback502 =
        res.status === 502
          ? 'Impossible de lire la page de cette URL (site qui bloque les accès automatiques, erreur réseau, etc.). Renseignez entreprise et poste à la main.'
          : '';
      const message = fromJson || fallback502 || res.statusText || `Erreur ${res.status}`;
      throw new Error(message);
    }
    if (typeof parsed.error === 'string') throw new Error(parsed.error);
    const out = parsed as unknown as JobMetadataFromUrl;
    return { ...out, jobUrl: typeof out.jobUrl === 'string' && out.jobUrl.trim() ? out.jobUrl.trim() : canonicalUrl };
  },
};

function mapRowToUserCV(row: any): UserCV {
  return {
    id: row.id,
    title: row.title || 'Mon CV',
    content: (row.content as CVContent) || {},
    atsScore: row.ats_score ?? null,
    atsAnalyzedAt: row.ats_analyzed_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const cvService = {
  getAll: async (): Promise<UserCV[]> => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error('Non authentifié');
    const { data, error } = await supabase
      .from('user_cvs')
      .select('*')
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false });
    if (error) throw error;
    return (data || []).map(mapRowToUserCV);
  },

  getById: async (id: string): Promise<UserCV> => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error('Non authentifié');
    const { data, error } = await supabase
      .from('user_cvs')
      .select('*')
      .eq('id', id)
      .eq('user_id', user.id)
      .single();
    if (error) throw error;
    return mapRowToUserCV(data);
  },

  getOrCreateDefault: async (): Promise<UserCV> => {
    const list = await cvService.getAll();
    if (list.length > 0) return list[0];
    return cvService.create({ title: 'Mon CV', content: {} });
  },

  create: async (payload: { title: string; content: CVContent }): Promise<UserCV> => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error('Non authentifié');
    const { data, error } = await supabase
      .from('user_cvs')
      .insert({
        user_id: user.id,
        title: payload.title,
        content: payload.content,
      })
      .select()
      .single();
    if (error) throw error;
    return mapRowToUserCV(data);
  },

  update: async (
    id: string,
    payload: { title?: string; content?: CVContent; atsScore?: number | null }
  ): Promise<UserCV> => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error('Non authentifié');
    const updatePayload: any = {};
    if (payload.title !== undefined) updatePayload.title = payload.title;
    if (payload.content !== undefined) updatePayload.content = payload.content;
    if (payload.atsScore !== undefined) {
      updatePayload.ats_score = payload.atsScore;
      updatePayload.ats_analyzed_at = payload.atsScore != null ? new Date().toISOString() : null;
    }
    const { data, error } = await supabase
      .from('user_cvs')
      .update(updatePayload)
      .eq('id', id)
      .eq('user_id', user.id)
      .select()
      .single();
    if (error) throw error;
    return mapRowToUserCV(data);
  },

  delete: async (id: string): Promise<void> => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error('Non authentifié');
    const { error } = await supabase.from('user_cvs').delete().eq('id', id).eq('user_id', user.id);
    if (error) throw error;
  },
};

function mapRowToGeneratedLetter(row: any): GeneratedLetter {
  return {
    id: row.id,
    title: row.title || 'Lettre de motivation',
    content: row.content,
    companyName: row.company_name ?? null,
    position: row.position ?? null,
    applicationId: row.application_id ?? null,
    createdAt: row.created_at,
  };
}

export const letterService = {
  getAll: async (): Promise<GeneratedLetter[]> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Non authentifié');
    const { data, error } = await supabase
      .from('generated_letters')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []).map(mapRowToGeneratedLetter);
  },

  create: async (payload: { title: string; content: string; companyName?: string; position?: string; applicationId?: number }): Promise<GeneratedLetter> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Non authentifié');
    const { data, error } = await supabase
      .from('generated_letters')
      .insert({
        user_id: user.id,
        title: payload.title,
        content: payload.content,
        company_name: payload.companyName ?? null,
        position: payload.position ?? null,
        application_id: payload.applicationId ?? null,
      })
      .select()
      .single();
    if (error) throw error;
    return mapRowToGeneratedLetter(data);
  },

  delete: async (id: string): Promise<void> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Non authentifié');
    const { error } = await supabase.from('generated_letters').delete().eq('id', id).eq('user_id', user.id);
    if (error) throw error;
  },
};

function mapRowToCVAnalysis(row: any): CVAnalysis {
  return {
    id: row.id,
    type: row.type,
    resultText: row.result_text ?? null,
    resultJson: row.result_json ?? null,
    createdAt: row.created_at,
  };
}

export const cvAnalysisService = {
  getAll: async (limit: number = 20): Promise<CVAnalysis[]> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Non authentifié');
    const { data, error } = await supabase
      .from('cv_analyses')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data || []).map(mapRowToCVAnalysis);
  },

  create: async (payload: { type: 'alternance' | 'ats'; resultText?: string; resultJson?: Record<string, unknown>; userCvId?: string }): Promise<CVAnalysis> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Non authentifié');
    const { data, error } = await supabase
      .from('cv_analyses')
      .insert({
        user_id: user.id,
        user_cv_id: payload.userCvId ?? null,
        type: payload.type,
        result_text: payload.resultText ?? null,
        result_json: payload.resultJson ?? null,
      })
      .select()
      .single();
    if (error) throw error;
    return mapRowToCVAnalysis(data);
  },
};

/** Préparation d’entretien (questions + points CV) */
export const interviewPrepService = {
  mapRow(row: Record<string, unknown>): InterviewPrep {
    const questions = Array.isArray(row.questions)
      ? row.questions.filter((q): q is string => typeof q === 'string')
      : [];
    const cvTalkingPoints = Array.isArray(row.cv_talking_points)
      ? row.cv_talking_points.filter((q): q is string => typeof q === 'string')
      : [];
    return {
      id: String(row.id),
      applicationId: Number(row.application_id),
      questions,
      cvTalkingPoints,
      generatedAt: String(row.generated_at ?? ''),
    };
  },

  getByApplicationId: async (applicationId: number): Promise<InterviewPrep | null> => {
    const { data, error } = await supabase
      .from('interview_preps')
      .select('*')
      .eq('application_id', applicationId)
      .maybeSingle();
    if (error) {
      if (isSupabaseSchemaError(error)) return null;
      throw error;
    }
    return data ? interviewPrepService.mapRow(data as Record<string, unknown>) : null;
  },

  getByApplicationIds: async (applicationIds: number[]): Promise<InterviewPrep[]> => {
    if (applicationIds.length === 0) return [];
    const { data, error } = await supabase
      .from('interview_preps')
      .select('*')
      .in('application_id', applicationIds);
    if (error) {
      if (isSupabaseSchemaError(error)) return [];
      throw error;
    }
    return (data || []).map((row) => interviewPrepService.mapRow(row as Record<string, unknown>));
  },

  generate: async (applicationId: number): Promise<InterviewPrep> => {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, '') || '';
    const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error('Configuration Supabase manquante.');
    }
    const accessToken = await getUserAccessTokenForEdgeFunctions();
    const res = await fetch(`${supabaseUrl}/functions/v1/prepare-interview`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        apikey: supabaseAnonKey,
      },
      body: JSON.stringify({ applicationId }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        (body as { error?: string }).error || res.statusText || 'Impossible de générer la préparation.'
      );
    }
    const questions = Array.isArray(body.questions) ? body.questions : [];
    const cvTalkingPoints = Array.isArray(body.cvTalkingPoints) ? body.cvTalkingPoints : [];
    if (!questions.length) {
      throw new Error((body as { error?: string }).error || 'Préparation vide.');
    }
    return {
      id: String(body.id ?? ''),
      applicationId: Number(body.applicationId ?? applicationId),
      questions,
      cvTalkingPoints,
      generatedAt: String(body.generatedAt ?? new Date().toISOString()),
    };
  },
};

export const rgpdService = {
  /** Droit à la portabilité — export de toutes les données personnelles */
  exportMyData: async (): Promise<Record<string, unknown>> => {
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser) throw new Error('Non authentifié');

    const [
      profileRes,
      applicationsRes,
      eventsRes,
      cvsRes,
      lettersRes,
      analysesRes,
      prepsRes,
      notificationsRes,
      clicksRes,
      alertsRes,
      dispatchesRes,
      cvthequeRes,
      deliveriesRes,
    ] = await Promise.all([
      supabase.from('users').select('*').eq('id', authUser.id).single(),
      supabase.from('applications').select('*').eq('user_id', authUser.id).order('created_at', { ascending: false }),
      supabase
        .from('application_events')
        .select('id, application_id, event_type, from_status, to_status, summary, metadata, created_at')
        .eq('user_id', authUser.id)
        .order('created_at', { ascending: false }),
      supabase.from('user_cvs').select('*').eq('user_id', authUser.id),
      supabase.from('generated_letters').select('*').eq('user_id', authUser.id).order('created_at', { ascending: false }),
      supabase.from('cv_analyses').select('id, type, result_text, result_json, created_at').eq('user_id', authUser.id).order('created_at', { ascending: false }),
      supabase
        .from('interview_preps')
        .select('id, application_id, questions, cv_talking_points, generated_at')
        .eq('user_id', authUser.id),
      supabase
        .from('user_notifications')
        .select('id, type, title, body, link, read_at, metadata, created_at')
        .eq('user_id', authUser.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('job_offer_clicks')
        .select('id, job_offer_id, created_at')
        .eq('user_id', authUser.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('job_alerts')
        .select('id, label, keywords, location, domain, education_level, contract, remote, source, active, created_at, updated_at')
        .eq('user_id', authUser.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('email_dispatches')
        .select('id, occurred_at, email_type, status')
        .eq('user_id', authUser.id)
        .order('occurred_at', { ascending: false }),
      supabase
        .from('cvtheque_simulations')
        .select('id, application_id, job_url, offer_text, result_json, score_visibilite, created_at, updated_at')
        .eq('user_id', authUser.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('job_alert_deliveries')
        .select('id, alert_id, job_offer_id, emailed_at')
        .order('emailed_at', { ascending: false }),
    ]);

    if (profileRes.error) throw profileRes.error;
    if (applicationsRes.error) throw applicationsRes.error;
    if (eventsRes.error) throw eventsRes.error;
    if (cvsRes.error) throw cvsRes.error;
    if (lettersRes.error) throw lettersRes.error;
    if (analysesRes.error) throw analysesRes.error;
    if (prepsRes.error) throw prepsRes.error;
    if (notificationsRes.error) throw notificationsRes.error;
    if (clicksRes.error) throw clicksRes.error;
    if (alertsRes.error && !isSupabaseSchemaError(alertsRes.error)) throw alertsRes.error;
    if (dispatchesRes.error && !isSupabaseSchemaError(dispatchesRes.error)) throw dispatchesRes.error;
    if (cvthequeRes.error && !isSupabaseSchemaError(cvthequeRes.error)) throw cvthequeRes.error;
    if (deliveriesRes.error && !isSupabaseSchemaError(deliveriesRes.error)) throw deliveriesRes.error;

    const avatar = await exportAvatar(
      profileRes.data && typeof profileRes.data === 'object'
        ? (profileRes.data as { avatar_url?: unknown }).avatar_url
        : null
    );

    const identities = Array.isArray(authUser.identities)
      ? authUser.identities.map((identity) => identity.provider)
      : [];

    return {
      exportDate: new Date().toISOString(),
      purpose: 'Export des données personnelles (RGPD - droit à la portabilité)',
      account: {
        id: authUser.id,
        email: authUser.email ?? null,
        createdAt: authUser.created_at ?? null,
        lastSignInAt: authUser.last_sign_in_at ?? null,
        providers: identities,
      },
      profile: profileRes.data ?? null,
      applications: applicationsRes.data ?? [],
      applicationEvents: eventsRes.data ?? [],
      cvs: cvsRes.data ?? [],
      generatedLetters: lettersRes.data ?? [],
      cvAnalyses: analysesRes.data ?? [],
      interviewPreps: prepsRes.data ?? [],
      notifications: notificationsRes.data ?? [],
      jobOfferClicks: clicksRes.data ?? [],
      jobAlerts: alertsRes.error ? [] : (alertsRes.data ?? []),
      jobAlertDeliveries: deliveriesRes.error ? [] : (deliveriesRes.data ?? []),
      emailDispatches: dispatchesRes.error ? [] : (dispatchesRes.data ?? []),
      cvthequeSimulations: cvthequeRes.error ? [] : (cvthequeRes.data ?? []),
      avatar,
      browser: {
        rhythmCalendar: loadRhythmConfig(),
        rhythmShareIncludesNameAndSchool: loadShareIdentity(),
      },
    };
  },

  /** Droit à l'effacement — suppression du compte et de toutes les données (Edge Function) */
  deleteMyAccount: async (): Promise<void> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error('Non authentifié');

    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, '') || '';
    const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error('Configuration Supabase manquante');
    }

    const res = await fetch(`${supabaseUrl}/functions/v1/delete-user`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
        apikey: supabaseAnonKey,
      },
      body: JSON.stringify({}),
    });

    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((body as { error?: string }).error || 'Impossible de supprimer le compte');
    }
  },
};

