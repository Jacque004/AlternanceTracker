export type CvthequeNiveau = 'large' | 'specifique' | 'stricte';
export type CvthequeOu = 'titre' | 'competences' | 'experiences' | 'autre';

export interface CvthequeRecherche {
  niveau: CvthequeNiveau;
  poste: string;
  tout_le_cv: string;
  filtres: string[];
  profil: string;
}

export interface CvthequeMotPresent {
  mot: string;
  ou: CvthequeOu;
}

export interface CvthequeDiagnostic {
  niveau: CvthequeNiveau;
  mots_presents: CvthequeMotPresent[];
  mots_absents_possedes: string[];
  mots_absents_non_possedes: string[];
}

export interface CvthequeAction {
  rang: number;
  titre: string;
  detail: string;
}

export interface CvthequeResult {
  recherches: CvthequeRecherche[];
  diagnostic: CvthequeDiagnostic[];
  actions: CvthequeAction[];
  score_visibilite: number;
}

const NIVEAUX: CvthequeNiveau[] = ['large', 'specifique', 'stricte'];

export function scoreFromDiagnostic(diagnostic: CvthequeDiagnostic[]): number {
  const ratios: number[] = [];
  for (const item of diagnostic) {
    const present = item.mots_presents.length;
    const missing = item.mots_absents_possedes.length + item.mots_absents_non_possedes.length;
    const total = present + missing;
    if (total === 0) continue;
    ratios.push(present / total);
  }
  if (ratios.length === 0) return 0;
  const avg = ratios.reduce((sum, value) => sum + value, 0) / ratios.length;
  return Math.round(Math.min(100, Math.max(0, avg * 100)));
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

const JOB_BOARD_PHRASE =
  /\b(?:la\s+)?(?:plateforme|site(?:\s+web)?|cvth[eè]que)\s+hello\s*work\b/gi;
const JOB_BOARD_ON = /\bsur\s+hello\s*work\b/gi;
const JOB_BOARD_NAME = /\bhello\s*work\b/gi;

/** Retire le nom d’une CVthèque commerciale. On parle seulement de « la CVthèque ». */
export function omitJobBoardNames(value: string): string {
  return value
    .replace(JOB_BOARD_PHRASE, 'la CVthèque')
    .replace(JOB_BOARD_ON, 'dans la CVthèque')
    .replace(JOB_BOARD_NAME, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\(\s*\)/g, '')
    .trim();
}

/** Nettoie les textes déjà affichés sans recalculer le score. */
export function withoutJobBoardNames(result: CvthequeResult): CvthequeResult {
  const clean = (value: string) => omitJobBoardNames(value);
  return {
    ...result,
    recherches: result.recherches.map((item) => ({
      ...item,
      poste: clean(item.poste),
      tout_le_cv: clean(item.tout_le_cv),
      filtres: item.filtres.map(clean).filter(Boolean),
      profil: clean(item.profil),
    })),
    diagnostic: result.diagnostic.map((item) => ({
      ...item,
      mots_presents: item.mots_presents
        .map((mot) => ({ ...mot, mot: clean(mot.mot) }))
        .filter((mot) => mot.mot),
      mots_absents_possedes: item.mots_absents_possedes.map(clean).filter(Boolean),
      mots_absents_non_possedes: item.mots_absents_non_possedes.map(clean).filter(Boolean),
    })),
    actions: result.actions.map((item) => ({
      ...item,
      titre: clean(item.titre),
      detail: clean(item.detail),
    })),
  };
}

function clip(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  const text = omitJobBoardNames(value.replace(/\s+/g, ' '));
  return text.slice(0, max);
}

function stringList(value: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    const rec = asRecord(item);
    const text = clip(typeof item === 'string' ? item : rec?.mot ?? rec?.texte, maxLen);
    if (!text) continue;
    out.push(text);
    if (out.length >= maxItems) break;
  }
  return out;
}

function niveauOf(value: unknown): CvthequeNiveau | null {
  const raw = clip(value, 40)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!raw) return null;
  if (raw.includes('large')) return 'large';
  if (raw.includes('specif')) return 'specifique';
  if (raw.includes('strict')) return 'stricte';
  return null;
}

function ouOf(value: unknown): CvthequeOu {
  const raw = clip(value, 40)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (raw.includes('titr') || raw.includes('poste') || raw.includes('profil')) return 'titre';
  if (raw.includes('comp')) return 'competences';
  if (raw.includes('exp') || raw.includes('stage')) return 'experiences';
  if (raw === 'titre' || raw === 'competences' || raw === 'experiences' || raw === 'autre') return raw;
  return 'autre';
}

function motsPresents(value: unknown): CvthequeMotPresent[] {
  if (!Array.isArray(value)) return [];
  const out: CvthequeMotPresent[] = [];
  for (const item of value) {
    if (typeof item === 'string') {
      const mot = clip(item, 120);
      if (mot) out.push({ mot, ou: 'autre' });
    } else {
      const rec = asRecord(item);
      if (!rec) continue;
      const mot = clip(rec.mot ?? rec.mot_cle ?? rec.keyword ?? rec.texte, 120);
      if (!mot) continue;
      out.push({ mot, ou: ouOf(rec.ou ?? rec.endroit ?? rec.section) });
    }
    if (out.length >= 20) break;
  }
  return out;
}

function asItemList(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  const rec = asRecord(value);
  if (!rec) return [];
  return NIVEAUX.map((niveau) => {
    const item = rec[niveau];
    const row = asRecord(item);
    return row ? { ...row, niveau } : null;
  }).filter((item) => item !== null);
}

function pickRecherche(raw: unknown, index: number): CvthequeRecherche | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const niveau = niveauOf(rec.niveau ?? rec.level ?? rec.type) ?? NIVEAUX[index] ?? null;
  if (!niveau) return null;
  const poste = clip(rec.poste ?? rec.poste_actuel ?? rec.poste_actuel_ou_recherche, 2000);
  const tout = clip(rec.tout_le_cv ?? rec.recherche_cv ?? rec.cv ?? rec.recherche_sur_tout_le_cv, 2000);
  const profil = clip(rec.profil ?? rec.phrase ?? rec.profil_recherche, 500);
  const filtres = stringList(rec.filtres ?? rec.filters, 8, 200);
  if (!poste || !tout || !profil) return null;
  return {
    niveau,
    poste,
    tout_le_cv: tout,
    filtres: filtres.length > 0 ? filtres : ['Filtres à préciser selon la localisation de l’offre'],
    profil,
  };
}

function pickDiagnostic(raw: unknown, index: number): CvthequeDiagnostic | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const niveau = niveauOf(rec.niveau ?? rec.level ?? rec.type) ?? NIVEAUX[index] ?? null;
  if (!niveau) return null;
  return {
    niveau,
    mots_presents: motsPresents(rec.mots_presents ?? rec.motsPresents ?? rec.presents),
    mots_absents_possedes: stringList(
      rec.mots_absents_possedes ?? rec.motsAbsentsPossedes ?? rec.absents_possedes,
      20,
      120,
    ),
    mots_absents_non_possedes: stringList(
      rec.mots_absents_non_possedes ??
        rec.motsAbsentsNonPossedes ??
        rec.absents_non_possedes ??
        rec.axe_progression,
      20,
      120,
    ),
  };
}

function pickAction(raw: unknown, index: number): CvthequeAction | null {
  if (typeof raw === 'string') {
    const detail = clip(raw, 600);
    if (!detail) return null;
    return { rang: index + 1, titre: `Action ${index + 1}`, detail };
  }
  const rec = asRecord(raw);
  if (!rec) return null;
  const titre = clip(rec.titre ?? rec.title ?? rec.action, 200);
  const detail = clip(rec.detail ?? rec.details ?? rec.description ?? rec.texte, 600);
  if (!titre || !detail) return null;
  const rangRaw = Number(rec.rang ?? rec.impact ?? rec.ordre ?? index + 1);
  const rang = Number.isFinite(rangRaw) ? Math.min(9, Math.max(1, Math.round(rangRaw))) : index + 1;
  return { rang, titre, detail };
}

export function extractJsonObject(raw: string): string {
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence?.[1]) text = fence[1].trim();
  const start = text.indexOf('{');
  if (start < 0) throw new Error('La réponse de l’IA est illisible. Relancez la simulation.');
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  throw new Error('La réponse de l’IA est incomplète. Relancez la simulation.');
}

function alignByNiveau<T extends { niveau: CvthequeNiveau }>(items: T[]): T[] | null {
  const map = new Map<CvthequeNiveau, T>();
  for (const item of items) {
    if (!map.has(item.niveau)) map.set(item.niveau, item);
  }
  if (map.size !== 3) return null;
  return NIVEAUX.map((niveau) => map.get(niveau)!);
}

export function normalizeCvthequeResult(input: unknown): CvthequeResult {
  const rec = asRecord(input);
  if (!rec) throw new Error('La réponse de l’IA est illisible. Relancez la simulation.');
  const recherches = alignByNiveau(
    asItemList(rec.recherches ?? rec.searches)
      .map((item, index) => pickRecherche(item, index))
      .filter((item): item is CvthequeRecherche => item !== null),
  );
  const diagnostic = alignByNiveau(
    asItemList(rec.diagnostic ?? rec.diagnostics)
      .map((item, index) => pickDiagnostic(item, index))
      .filter((item): item is CvthequeDiagnostic => item !== null),
  );
  const actionSource = Array.isArray(rec.actions)
    ? rec.actions
    : Array.isArray(rec.plan)
      ? rec.plan
      : [];
  const actions = actionSource
    .map((item, index) => pickAction(item, index))
    .filter((item): item is CvthequeAction => item !== null)
    .sort((a, b) => a.rang - b.rang)
    .slice(0, 5);
  if (!recherches || !diagnostic) {
    throw new Error('La réponse de l’IA ne contient pas les 3 recherches attendues. Relancez la simulation.');
  }
  if (actions.length < 5) {
    throw new Error('La réponse de l’IA ne contient pas le plan d’action complet. Relancez la simulation.');
  }
  return {
    recherches,
    diagnostic,
    actions,
    score_visibilite: scoreFromDiagnostic(diagnostic),
  };
}

export function parseCvthequeModelText(raw: string): CvthequeResult {
  const jsonStr = extractJsonObject(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    throw new Error('La réponse de l’IA est illisible. Relancez la simulation.');
  }
  return normalizeCvthequeResult(parsed);
}
