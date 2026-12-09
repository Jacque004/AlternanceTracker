import { describe, expect, it } from 'vitest';
import {
  alreadyNudgedForPeriod,
  buildNudgeHtml,
  buildNudgeSnapshot,
  buildNudgeSubject,
  isValidEmail,
  isWithinParisSendWindow,
  signUnsubscribeToken,
  verifyUnsubscribeToken,
} from '../../../supabase/functions/_shared/inactivityNudge';

const appUrl = 'https://alternancetracker.fr/applications';

function htmlFor(snapshot: ReturnType<typeof buildNudgeSnapshot>, firstName = 'Camille') {
  return buildNudgeHtml({
    firstName,
    snapshot,
    appUrl,
    unsubscribeUrl: 'https://example.test/unsubscribe',
  });
}

describe('fenêtre d’envoi à Paris', () => {
  it('accepte 9h00 et refuse 19h00, en hiver comme en été', () => {
    expect(isWithinParisSendWindow(new Date('2026-01-15T08:00:00Z'))).toBe(true);
    expect(isWithinParisSendWindow(new Date('2026-01-15T07:59:00Z'))).toBe(false);
    expect(isWithinParisSendWindow(new Date('2026-01-15T17:59:00Z'))).toBe(true);
    expect(isWithinParisSendWindow(new Date('2026-01-15T18:00:00Z'))).toBe(false);
    expect(isWithinParisSendWindow(new Date('2026-07-15T07:00:00Z'))).toBe(true);
    expect(isWithinParisSendWindow(new Date('2026-07-15T06:59:00Z'))).toBe(false);
    expect(isWithinParisSendWindow(new Date('2026-07-15T16:59:00Z'))).toBe(true);
    expect(isWithinParisSendWindow(new Date('2026-07-15T17:00:00Z'))).toBe(false);
  });
});

describe('contenu de la relance', () => {
  it('omet les compteurs à zéro et garde un seul bouton', () => {
    const snapshot = buildNudgeSnapshot(
      [
        {
          status: 'interview',
          applicationDate: '2026-11-01',
          createdAt: '2026-11-01T10:00:00Z',
          interviewDate: '2026-12-20',
        },
      ],
      '2026-12-09'
    );
    expect(snapshot.inProgress).toBe(1);
    expect(snapshot.toFollowUp).toBe(0);
    expect(snapshot.nextStep).toEqual({ kind: 'entretien', label: '20/12' });

    const html = htmlFor(snapshot);
    expect(html).toContain('1 candidature en cours');
    expect(html).toContain('entretien le 20/12');
    expect(html).not.toContain('à relancer');
    expect(html).not.toContain('0 candidature');
    expect(html.match(/display: inline-block/g)).toHaveLength(1);
    expect(html).toContain('Reprendre où j’en étais');
    expect(html).toContain('Ne plus recevoir ces relances');
  });

  it('propose une première offre s’il n’y a aucune candidature', () => {
    const snapshot = buildNudgeSnapshot([], '2026-12-09');
    const html = htmlFor(snapshot);
    expect(html).toContain('Ajouter une première offre');
    expect(html).not.toContain('Voici où vous en étiez');
    expect(html).not.toContain('0 candidature');
    expect(html).not.toContain('à relancer');
  });

  it('compte les relances dues et n’affiche pas l’entretien passé', () => {
    const snapshot = buildNudgeSnapshot(
      [
        {
          status: 'pending',
          applicationDate: '2026-11-01',
          createdAt: '2026-11-01T10:00:00Z',
          interviewDate: null,
        },
        {
          status: 'interview',
          applicationDate: '2026-10-01',
          createdAt: '2026-10-01T10:00:00Z',
          interviewDate: '2026-11-02',
        },
        {
          status: 'rejected',
          applicationDate: '2026-09-01',
          createdAt: '2026-09-01T10:00:00Z',
        },
      ],
      '2026-12-09'
    );
    expect(snapshot.inProgress).toBe(2);
    expect(snapshot.toFollowUp).toBe(1);
    expect(snapshot.nextStep).toEqual({ kind: 'relance', label: '08/11' });
  });

  it('échappe le prénom et l’objet', () => {
    expect(buildNudgeSubject('Camille')).toBe('Camille, votre alternance n’attend que vous');
    expect(buildNudgeSubject('  ')).toBe('Votre alternance n’attend que vous');
    const html = htmlFor(buildNudgeSnapshot([], '2026-12-09'), '<script>');
    expect(html).toContain('Bonjour &lt;script&gt;,');
    expect(html).not.toContain('<script>');
  });
});

describe('une seule relance par période', () => {
  it('bloque tant que la personne ne s’est pas reconnectée', () => {
    const lastConnection = '2026-11-01T10:00:00.000Z';
    expect(alreadyNudgedForPeriod(null, lastConnection)).toBe(false);
    expect(alreadyNudgedForPeriod('2026-11-20T09:00:00.000Z', lastConnection)).toBe(true);
    expect(alreadyNudgedForPeriod('2026-10-01T09:00:00.000Z', lastConnection)).toBe(false);
  });
});

describe('e-mail valide et jeton de désabonnement', () => {
  it('refuse une adresse vide ou mal formée', () => {
    expect(isValidEmail('')).toBe(false);
    expect(isValidEmail('pas-une-adresse')).toBe(false);
    expect(isValidEmail('camille@example.com')).toBe(true);
  });

  it('reconnaît seulement un jeton signé avec le secret', async () => {
    const userId = '11111111-1111-4111-8111-111111111111';
    const token = await signUnsubscribeToken(userId, 'secret');
    expect(await verifyUnsubscribeToken(token, 'secret')).toBe(userId);
    expect(await verifyUnsubscribeToken(token, 'autre')).toBeNull();
    expect(await verifyUnsubscribeToken(`${userId}.abcd`, 'secret')).toBeNull();
  });
});
