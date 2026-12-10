import type { CVContent } from '../types';

export {
  extractJsonObject,
  normalizeCvthequeResult,
  omitJobBoardNames,
  withoutJobBoardNames,
  parseCvthequeModelText,
  scoreFromDiagnostic,
} from '../../../supabase/functions/_shared/cvthequeResult.ts';

export type {
  CvthequeAction,
  CvthequeDiagnostic,
  CvthequeMotPresent,
  CvthequeNiveau,
  CvthequeOu,
  CvthequeRecherche,
  CvthequeResult,
} from '../../../supabase/functions/_shared/cvthequeResult.ts';

export const NIVEAU_LABEL: Record<'large' | 'specifique' | 'stricte', string> = {
  large: 'Large',
  specifique: 'Spécifique',
  stricte: 'Stricte',
};

export const OU_LABEL: Record<'titre' | 'competences' | 'experiences' | 'autre', string> = {
  titre: 'Titre',
  competences: 'Compétences',
  experiences: 'Expériences',
  autre: 'CV',
};

export const CVTHEQUE_DISCLAIMER =
  'Simulation : estimation indicative, pas une garantie de visibilité.';

/** Texte envoyé à la simulation. Le CV enregistré est relu à chaque recalcul. */
export function cvContentToPlainText(content: CVContent): string {
  const blocks: string[] = [];
  const push = (label: string, value?: string | null) => {
    const text = value?.trim();
    if (text) blocks.push(`${label}\n${text}`);
  };
  const name = [content.coord_prenom, content.coord_nom].filter((part) => part?.trim()).join(' ').trim();
  if (name) blocks.push(name);
  push('TITRE / PROFIL', content.titre_profil);
  push('EXPÉRIENCE PROFESSIONNELLE', content.experience);
  push('FORMATION', content.formation);
  push('COMPÉTENCES', content.competences);
  push('LANGUES', content.langues);
  push("CENTRES D'INTÉRÊT", content.centres_interet);
  const coords = [content.coord_email, content.coord_telephone, content.coord_ville, content.coordonnees]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join('\n');
  push('COORDONNÉES', coords);
  return blocks.join('\n\n').trim();
}

/** Le CV enregistré a été modifié après la simulation. */
export function isCvNewer(
  cvUpdatedAt: string | null | undefined,
  simulationCvUpdatedAt: string | null | undefined,
): boolean {
  if (!cvUpdatedAt || !simulationCvUpdatedAt) return false;
  const cvTime = Date.parse(cvUpdatedAt);
  const simulationTime = Date.parse(simulationCvUpdatedAt);
  if (Number.isNaN(cvTime) || Number.isNaN(simulationTime)) return false;
  return cvTime > simulationTime + 1000;
}
