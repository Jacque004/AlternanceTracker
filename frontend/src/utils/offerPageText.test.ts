import { describe, expect, it } from 'vitest';
import { offerTextFromMetadata } from './jobOfferImport';
import {
  cleanJinaReaderText,
  formatFranceTravailOffer,
  franceTravailOfferId,
  isSubstantialOfferText,
  mergeOfferTexts,
  offerTextFromSources,
} from './offerPageText';

const longMission = `Vous participez à la conception d’applications. `.repeat(40);

describe('texte complet d’une offre', () => {
  it('conserve toute la description JSON-LD, au-delà d’un extrait de 500 caractères', () => {
    const html = `<!DOCTYPE html><html><head>
      <script type="application/ld+json">
        ${JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'JobPosting',
          title: 'Développeur en alternance',
          hiringOrganization: { '@type': 'Organization', name: 'Atelier' },
          description: `<p>Missions</p><p>${longMission}</p><p>Profil : Bac+3, compétence React exigée.</p>`,
          responsibilities: ['Développer l’API', 'Participer aux revues de code'],
          skills: ['React', 'TypeScript'],
        })}
      </script>
      <title>Développeur en alternance</title>
    </head><body><nav>Se connecter Accepter tout les cookies newsletter</nav></body></html>`;

    const text = offerTextFromSources(html);
    expect(text.length).toBeGreaterThan(500);
    expect(text).toContain('Développeur en alternance');
    expect(text).toContain('Atelier');
    expect(text).toContain('React');
    expect(text).toContain('Développer l’API');
    expect(text).not.toContain('Se connecter');
  });

  it('retire l’en-tête Jina et garde le corps de l’annonce', () => {
    const raw = `Title: Développeur
URL Source: https://exemple.fr/offre
Markdown Content:
# Développeur en alternance

Missions : concevoir le produit.
Profil recherché : alternance sur 24 mois, compétence en analyse.`;
    const text = cleanJinaReaderText(raw);
    expect(text).not.toMatch(/URL Source/i);
    expect(text).not.toMatch(/Markdown Content/i);
    expect(text).toContain('concevoir le produit');
    expect(text).toContain('Profil recherché');
  });

  it('reconnaît une fiche France Travail et ajoute les compétences absentes du paragraphe', () => {
    expect(franceTravailOfferId('https://candidat.francetravail.fr/offres/recherche/detail/214NTXV')).toBe('214NTXV');
    expect(franceTravailOfferId('https://exemple.fr/detail/214NTXV')).toBeNull();

    const text = formatFranceTravailOffer({
      intitule: 'Employé de rayon en alternance',
      description: 'Mise en rayon et accueil. Contrat en alternance.',
      entreprise: { nom: 'BOLLEDIS' },
      lieuTravail: { libelle: '72 - LE MANS' },
      competences: [
        { libelle: 'Gestion des stocks', exigence: 'E' },
        { libelle: 'Relation client', exigence: 'S' },
      ],
    });
    expect(text).toContain('BOLLEDIS');
    expect(text).toContain('Gestion des stocks (exigée)');
    expect(text).toContain('Relation client (souhaitée)');
    expect(text).toContain('Mise en rayon');
  });

  it('remplace un extrait collé par le texte complet récupéré', () => {
    const snippet = 'Missions : concevoir des applications en alternance pour un profil bac+3.';
    const full = `${snippet} Compétences : React, TypeScript, tests. Profil recherché : rigueur et travail en équipe sur le contrat d’alternance.`;
    expect(mergeOfferTexts(snippet, full)).toBe(full);
    expect(mergeOfferTexts(full, 'Se connecter. Accepter tout les cookies. Newsletter.')).toBe(full);
  });

  it('distingue une annonce complète d’un extrait ou d’un menu de site', () => {
    expect(isSubstantialOfferText('Alternance développeur à Paris, rejoignez notre équipe dynamique.')).toBe(false);
    const shell = `${'Bienvenue sur le site. Découvrez nos services et nos actualités du moment. '.repeat(40)} Poste. Candidat.`;
    expect(isSubstantialOfferText(shell)).toBe(false);
    const offer = `Poste : Employé de rayon en alternance chez BOLLEDIS, Le Mans.
Missions : mise en rayon, accueil des clients et gestion des stocks.
Profil recherché : bac, sens du contact.
Compétences : relation client et organisation.
Contrat d’apprentissage de 12 mois.`;
    expect(isSubstantialOfferText(offer)).toBe(true);
  });

  it('préfère le corps complet renvoyé par la récupération du lien', () => {
    const full = `${longMission}Profil recherché : alternance, compétence Java.`;
    const text = offerTextFromMetadata({
      companyName: 'Atelier',
      position: 'Développeur en alternance',
      descriptionSnippet: 'Extrait trop court pour une analyse.',
      offerText: full,
      pageTitle: null,
      jobUrl: 'https://exemple.fr/offre',
    });
    expect(text).toContain('Profil recherché');
    expect(text.length).toBeGreaterThan(500);
    expect(text).not.toContain('Extrait trop court');
  });

  it('lit l’annonce quand le type JSON-LD encode le signe + et ignore le menu', () => {
    const posting = {
      '@context': 'https://schema.org',
      '@type': 'JobPosting',
      title: 'Alternance développeur',
      hiringOrganization: { '@type': 'Organization', name: 'Atelier Nord' },
      description: `<p>Les missions du poste</p><p>${'Concevoir des interfaces et des API en alternance. '.repeat(20)}</p><p>Profil recherché : bac+3, rigueur et travail en équipe.</p>`,
      skills: ['TypeScript', 'PostgreSQL'],
    };
    const html = `<html><body>
      <button data-action="click->analytics#push">Postuler</button>
      <nav>Se connecter Accepter tout les cookies newsletter</nav>
      <script type="application/ld&#x2B;json">${JSON.stringify(posting)}</script>
    </body></html>`;

    const text = offerTextFromSources(html);
    expect(text).toContain('Atelier Nord');
    expect(text).toContain('TypeScript');
    expect(text).toContain('PostgreSQL');
    expect(text).toContain('Concevoir des interfaces');
    expect(text).not.toContain('analytics#push');
    expect(text).not.toContain('Se connecter');
  });

  it('garde les paragraphes, retire le CDATA et les codes de contrat techniques', () => {
    const html = `<script type="application/ld+json">${JSON.stringify({
      '@type': 'JobPosting',
      title: 'Développeur',
      employmentType: 'CONTRACTOR',
      description:
        '<p>&lt;![CDATA[</p><p>Vous participez aux missions de l’équipe produit en alternance.</p><p>Profil recherché : bac+5, compétence en analyse et contrat d’apprentissage de 24 mois.</p><p>]]&gt;</p>',
    })}</script>`;

    const text = offerTextFromSources(html);
    expect(text).toContain('missions de l’équipe produit');
    expect(text).toContain('Profil recherché');
    expect(text).not.toContain('CDATA');
    expect(text).not.toContain('CONTRACTOR');
    expect(text).not.toMatch(/^- Vous participez/m);
  });

  it('décode les accents écrits en entités HTML', () => {
    const html = `<script type="application/ld+json">${JSON.stringify({
      '@type': 'JobPosting',
      title: 'D&eacute;veloppeur',
      description: `<p>${'Mission en alternance : comp&eacute;tence en analyse et profil recherch&eacute; bac+3. '.repeat(16)}</p>`,
    })}</script>`;

    const text = offerTextFromSources(html);
    expect(text).toContain('Développeur');
    expect(text).toContain('compétence');
    expect(text).toContain('recherché');
    expect(text).not.toContain('eacute');
  });

  it('ne laisse pas fuiter les attributs du site dans le texte visible', () => {
    const html = `<html><body>
      <header><button data-action="turbo:frame-missing@window->content-missing#handleFrameMissing">Menu</button></header>
      <main>
        <h2>Les missions du poste</h2>
        <p>${'Participer aux missions de développement en alternance, avec un profil bac+3 et des compétences en test. '.repeat(8)}</p>
        <h2>Profil recherché</h2>
        <p>Compétences : React et TypeScript. Contrat d’apprentissage.</p>
      </main>
    </body></html>`;

    const text = offerTextFromSources(html);
    expect(text).toContain('Participer aux missions');
    expect(text).toContain('React et TypeScript');
    expect(text).not.toContain('handleFrameMissing');
    expect(text).not.toContain('content-missing');
  });

  it('complète un JSON-LD trop court avec le corps de la page', () => {
    const html = `<html><body>
      <script type="application/ld+json">${JSON.stringify({
        '@type': 'JobPosting',
        title: 'Assistant commercial',
        description: `${'Mission d’alternance : accueil des clients et suivi des dossiers. Profil débutant, compétence relationnelle. '.repeat(6)}`,
      })}</script>
      <main>
        <h2>Les missions du poste</h2>
        <p>${'Organiser les rendez-vous clients et suivre les dossiers en alternance sur le secteur. '.repeat(12)}</p>
        <p>Profil recherché : bac+2 et aisance orale. Compétence attendue : logiciel UNIQUE-CRM-942.</p>
      </main>
    </body></html>`;

    const text = offerTextFromSources(html);
    expect(text).toContain('UNIQUE-CRM-942');
  });
});
