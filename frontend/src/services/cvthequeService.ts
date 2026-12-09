import { supabase } from '../lib/supabase';
import { isSupabaseSchemaError } from '../utils/supabaseSchema';
import {
  cvContentToPlainText,
  isCvNewer,
  type CvthequeResult,
} from '../utils/cvthequeVisibility';
import { aiService, cvService } from './supabaseService';

export interface CvthequeSummary {
  applicationId: number;
  userCvId: string | null;
  cvUpdatedAt: string | null;
  score: number;
  stale: boolean;
}

export interface SaveCvthequeInput {
  applicationId: number;
  userCvId?: string | null;
  cvUpdatedAt?: string | null;
  jobUrl?: string | null;
  offerText: string;
  result: CvthequeResult;
}

function schemaMessage(): Error {
  return new Error('La visibilité CVthèque n’est pas encore activée. Appliquez la migration puis réessayez.');
}

export const cvthequeSimulationService = {
  listSummaries: async (): Promise<CvthequeSummary[]> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Non authentifié');
    const { data, error } = await supabase
      .from('cvtheque_simulations')
      .select('application_id, user_cv_id, cv_updated_at, score_visibilite')
      .eq('user_id', user.id);
    if (error) {
      if (isSupabaseSchemaError(error)) return [];
      throw error;
    }
    const rows = data ?? [];
    const cvIds = [...new Set(rows.map((row) => row.user_cv_id).filter((id): id is string => Boolean(id)))];
    const cvDates = new Map<string, string>();
    if (cvIds.length > 0) {
      const { data: cvs, error: cvError } = await supabase
        .from('user_cvs')
        .select('id, updated_at')
        .in('id', cvIds);
      if (!cvError && cvs) {
        for (const cv of cvs) {
          if (cv.updated_at) cvDates.set(cv.id, cv.updated_at);
        }
      }
    }
    return rows.map((row) => ({
      applicationId: row.application_id,
      userCvId: row.user_cv_id ?? null,
      cvUpdatedAt: row.cv_updated_at ?? null,
      score: Number(row.score_visibilite) || 0,
      stale: isCvNewer(row.user_cv_id ? cvDates.get(row.user_cv_id) : null, row.cv_updated_at),
    }));
  },

  save: async (input: SaveCvthequeInput): Promise<void> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Non authentifié');
    const offerText = input.offerText.trim();
    if (offerText.length < 80) {
      throw new Error('Le texte de l’offre est trop court pour enregistrer le score.');
    }
    const { error } = await supabase.from('cvtheque_simulations').upsert(
      {
        user_id: user.id,
        application_id: input.applicationId,
        user_cv_id: input.userCvId ?? null,
        cv_updated_at: input.cvUpdatedAt ?? null,
        job_url: input.jobUrl?.trim() || null,
        offer_text: offerText.slice(0, 14000),
        result_json: input.result,
        score_visibilite: input.result.score_visibilite,
      },
      { onConflict: 'application_id' },
    );
    if (error) {
      if (isSupabaseSchemaError(error)) throw schemaMessage();
      throw new Error(error.message || 'Impossible d’enregistrer le score de visibilité.');
    }
  },

  recalculate: async (applicationId: number): Promise<number> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Non authentifié');
    const { data, error } = await supabase
      .from('cvtheque_simulations')
      .select('application_id, user_cv_id, job_url, offer_text')
      .eq('user_id', user.id)
      .eq('application_id', applicationId)
      .single();
    if (error) {
      if (isSupabaseSchemaError(error)) throw schemaMessage();
      throw new Error('Aucune simulation enregistrée pour cette candidature.');
    }
    if (!data.user_cv_id) {
      throw new Error('Ce score vient d’un CV collé. Relancez la simulation depuis Analyser une offre.');
    }
    const cv = await cvService.getById(data.user_cv_id);
    const cvText = cvContentToPlainText(cv.content);
    if (cvText.trim().length < 30) {
      throw new Error('Le CV enregistré est trop court pour mettre à jour le score.');
    }
    const result = await aiService.simulateCvtheque({
      offerText: data.offer_text,
      cvText,
    });
    await cvthequeSimulationService.save({
      applicationId,
      userCvId: cv.id,
      cvUpdatedAt: cv.updatedAt ?? new Date().toISOString(),
      jobUrl: data.job_url,
      offerText: data.offer_text,
      result,
    });
    return result.score_visibilite;
  },
};
