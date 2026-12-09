export interface User {
  id: number | string;
  email: string;
  firstName: string;
  lastName: string;
  createdAt?: string;
  /**
   * null : le compte n’a encore jamais ouvert l’application.
   * undefined : l’information n’est pas encore connue.
   */
  onboardingCompletedAt?: string | null;
  school?: string;
  formation?: string;
  studyYear?: string;
  /** Ville utilisée pour filtrer le catalogue d’offres */
  preferredLocation?: string;
  /** Domaine du catalogue d’offres */
  preferredDomain?: string;
  /** Niveau d’études du catalogue d’offres */
  preferredEducationLevel?: string;
  alternanceRhythm?: string;
  desiredStartDate?: string;
  linkedinUrl?: string;
  /** Photo affichable : lien signé du bucket privé, ou URL Google */
  avatarUrl?: string | null;
  /** Recevoir un résumé hebdo par email (actif si cron + Edge Function configurés) */
  weeklySummaryEnabled?: boolean;
  /** Recevoir les rappels (relances, entretiens) par email */
  reminderEmailsEnabled?: boolean;
  /** Ne plus recevoir l’e-mail unique après 14 jours sans connexion */
  inactivityNudgeUnsubscribed?: boolean;
  /** Recevoir les notifications in-app (icône cloche) */
  inAppNotificationsEnabled?: boolean;
  /** Accès au panneau d'administration */
  isAdmin?: boolean;
  /** Objectif de candidatures par semaine (affiché sur le dashboard) */
  applicationsGoal?: number | null;
  /** RGPD : date d'acceptation de la politique de confidentialité */
  privacyPolicyAcceptedAt?: string | null;
  /** RGPD : date d'acceptation des CGU */
  termsAcceptedAt?: string | null;
  /** Version de politique confirmée. Une autre version redemande la lecture. */
  privacyPolicyVersion?: string | null;
  /** Version des CGU confirmée. */
  termsVersion?: string | null;
  /** RGPD : consentement aux emails marketing */
  marketingEmailsConsent?: boolean;
}

export type UserNotificationType = 'welcome' | 'application_created' | 'weekly_followup' | 'job_alert';

export interface AdminRecentUser {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  created_at: string;
  is_admin: boolean;
}

export interface AdminStats {
  usersCount: number;
  applicationsCount: number;
  applicationsByStatus: Record<string, number>;
  usersLast7Days: number;
  applicationsLast7Days: number;
  monthlyData: Array<{ month: string; count: number }>;
  recentUsers: AdminRecentUser[];
}

export interface UserNotification {
  id: string;
  userId: string;
  type: UserNotificationType;
  title: string;
  body: string;
  link?: string | null;
  readAt?: string | null;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export type ApplicationStatus =
  | 'to_apply'
  | 'pending'
  | 'followed_up'
  | 'interview'
  | 'accepted'
  | 'rejected';

export type ApplicationEventType = 'created' | 'status_change' | 'relance' | 'interview_changed';

export interface ApplicationEvent {
  id: string;
  applicationId: number;
  userId: string;
  eventType: ApplicationEventType;
  fromStatus?: string | null;
  toStatus?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface Application {
  id: number;
  companyName: string;
  position: string;
  status: ApplicationStatus;
  applicationDate?: string;
  responseDate?: string;
  notes?: string;
  location?: string;
  salaryRange?: string;
  jobUrl?: string;
  /** Offre d'origine (table job_offers), si la candidature vient de /offres. */
  jobOfferId?: string | null;
  /** Date d'entretien (statut Entretien) */
  interviewDate?: string;
  /** Heure d'entretien (optionnel) */
  interviewTime?: string;
  /** Lieu d'entretien (optionnel) */
  interviewPlace?: string;
  /** Date de dernière relance (pour exclure des rappels) */
  lastRelanceAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface InterviewPrep {
  id: string;
  applicationId: number;
  questions: string[];
  cvTalkingPoints: string[];
  generatedAt: string;
}

/** Métadonnées extraites d’une page d’offre (Edge Function fetch-job-metadata) */
export interface JobMetadataFromUrl {
  companyName: string | null;
  position: string | null;
  descriptionSnippet: string | null;
  /** Corps complet de l’offre (missions, profil, compétences), quand la page le permet. */
  offerText?: string | null;
  pageTitle: string | null;
  jobUrl: string;
  /** Lieu si présent (ex. JSON-LD JobPosting) */
  location?: string | null;
  /** Fourchette ou montant si présent (ex. baseSalary) */
  salaryRange?: string | null;
}

/** Options de filtre/recherche/tri pour la liste des candidatures */
export interface ApplicationListParams {
  status?: string;
  search?: string;
  sortBy?: 'application_date' | 'created_at' | 'company_name' | 'status';
  sortOrder?: 'asc' | 'desc';
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
}

/** Résultat paginé des candidatures */
export interface ApplicationsResult {
  data: Application[];
  total: number;
}

export interface DashboardStatistics {
  total: number;
  statusDistribution: Partial<Record<ApplicationStatus, number>> & Record<string, number>;
  monthlyData: Array<{
    month: string;
    count: number;
  }>;
  responseRate: number;
  responded: number;
  toApply: number;
  pending: number;
  followedUp: number;
  interview: number;
  accepted: number;
  rejected: number;
  /** Candidatures créées cette semaine (pour objectif) */
  applicationsThisWeek?: number;
  /** Relances enregistrées cette semaine */
  relancesThisWeek?: number;
  /** Lettres générées / enregistrées cette semaine */
  lettersThisWeek?: number;
}

/** Sections standard pour un CV compatible ATS (titres reconnus par les logiciels de tri) */
export type CVSectionKey =
  | 'coordonnees'
  | 'titre_profil'
  | 'experience'
  | 'formation'
  | 'competences'
  | 'langues'
  | 'centres_interet';

export interface CVContent {
  coordonnees?: string;
  /** Champs structurés pour afficher/mettre en forme les coordonnées */
  coord_prenom?: string;
  coord_nom?: string;
  coord_email?: string;
  coord_telephone?: string;
  coord_adresse?: string;
  coord_ville?: string;
  coord_linkedin?: string;
  titre_profil?: string;
  experience?: string;
  formation?: string;
  competences?: string;
  langues?: string;
  centres_interet?: string;
}

export interface UserCV {
  id: string;
  title: string;
  content: CVContent;
  atsScore?: number | null;
  atsAnalyzedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

/** Résultat d’une analyse ATS */
export interface ATSAnalysisResult {
  score: number;
  tips: string[];
  suggestedKeywords?: string[];
}

export interface GeneratedLetter {
  id: string;
  title: string;
  content: string;
  companyName?: string | null;
  position?: string | null;
  applicationId?: number | null;
  createdAt?: string;
}

export interface CVAnalysis {
  id: string;
  type: 'alternance' | 'ats';
  resultText?: string | null;
  resultJson?: Record<string, unknown> | null;
  createdAt?: string;
}

