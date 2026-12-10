import { describe, expect, it } from 'vitest';
import {
  isCvNewer,
  normalizeCvthequeResult,
  parseCvthequeModelText,
  scoreFromDiagnostic,
} from './cvthequeVisibility';

function recherche(niveau: 'large' | 'specifique' | 'stricte') {
  return {
    niveau,
    poste: '(alternance OU alternant) ET (assistant)',
    tout_le_cv: '(marketing OU communication)',
    filtres: ['Rayon : 30 km'],
    profil: 'Un étudiant en alternance marketing.',
  };
}

function action(rang: number) {
  return { rang, titre: `Action ${rang}`, detail: `Détail ${rang} assez concret pour le CV.` };
}

describe('visibilité CVthèque', () => {
  it('calcule le score à partir des mots présents', () => {
    const score = scoreFromDiagnostic([
      {
        niveau: 'large',
        mots_presents: [{ mot: 'marketing', ou: 'competences' }],
        mots_absents_possedes: ['SEO'],
        mots_absents_non_possedes: [],
      },
      {
        niveau: 'specifique',
        mots_presents: [{ mot: 'alternance', ou: 'titre' }],
        mots_absents_possedes: [],
        mots_absents_non_possedes: ['Google Ads'],
      },
      {
        niveau: 'stricte',
        mots_presents: [],
        mots_absents_possedes: [],
        mots_absents_non_possedes: [],
      },
    ]);
    expect(score).toBe(50);
  });

  it('accepte un JSON entouré de markdown et impose le score du diagnostic', () => {
    const raw = `Voici le résultat :
\`\`\`json
${JSON.stringify({
  recherches: [recherche('large'), recherche('specifique'), recherche('stricte')],
  diagnostic: [
    {
      niveau: 'large',
      mots_presents: [{ mot: 'marketing', ou: 'titre' }],
      mots_absents_possedes: [],
      mots_absents_non_possedes: [],
    },
    {
      niveau: 'Spécifique',
      mots_presents: [],
      mots_absents_possedes: ['Excel'],
      mots_absents_non_possedes: [],
    },
    {
      niveau: 'stricte',
      mots_presents: [],
      mots_absents_possedes: [],
      mots_absents_non_possedes: ['SAP'],
    },
  ],
  actions: [1, 2, 3, 4, 5].map(action),
  score_visibilite: 99,
})}
\`\`\``;

    const result = parseCvthequeModelText(raw);
    expect(result.recherches.map((item) => item.niveau)).toEqual(['large', 'specifique', 'stricte']);
    expect(result.actions).toHaveLength(5);
    expect(result.score_visibilite).toBe(33);
    expect(result.diagnostic[1].mots_absents_possedes).toEqual(['Excel']);
  });

  it('retire Hellowork des textes affichés', () => {
    const result = normalizeCvthequeResult({
      recherches: [
        {
          ...recherche('large'),
          profil: 'Profil visible sur la plateforme Hellowork.',
        },
        recherche('specifique'),
        recherche('stricte'),
      ],
      diagnostic: [
        {
          niveau: 'large',
          mots_presents: [{ mot: 'alternance', ou: 'titre' }],
          mots_absents_possedes: [],
          mots_absents_non_possedes: [],
        },
        {
          niveau: 'specifique',
          mots_presents: [],
          mots_absents_possedes: [],
          mots_absents_non_possedes: [],
        },
        {
          niveau: 'stricte',
          mots_presents: [],
          mots_absents_possedes: [],
          mots_absents_non_possedes: [],
        },
      ],
      actions: [
        {
          rang: 1,
          titre: 'Configurer la CVthèque Hellowork',
          detail: 'Mettez à jour le CV sur HelloWork chaque semaine.',
        },
        ...[2, 3, 4, 5].map(action),
      ],
      score_visibilite: 10,
    });
    expect(result.recherches[0].profil).toBe('Profil visible sur la CVthèque.');
    expect(result.actions[0].titre).toBe('Configurer la CVthèque');
    expect(result.actions[0].detail).toBe('Mettez à jour le CV dans la CVthèque chaque semaine.');
    expect(JSON.stringify(result)).not.toMatch(/hello/i);
  });

  it('rejette une réponse sans les 3 recherches', () => {
    expect(() => normalizeCvthequeResult({
      recherches: [recherche('large')],
      diagnostic: [],
      actions: [1, 2, 3, 4, 5].map(action),
    })).toThrow(/3 recherches/);
  });

  it('détecte un CV modifié après la simulation', () => {
    expect(isCvNewer('2026-12-09T16:00:02.000Z', '2026-12-09T16:00:00.000Z')).toBe(true);
    expect(isCvNewer('2026-12-09T16:00:00.400Z', '2026-12-09T16:00:00.000Z')).toBe(false);
    expect(isCvNewer(null, '2026-12-09T16:00:00.000Z')).toBe(false);
  });
});
