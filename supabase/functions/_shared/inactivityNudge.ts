/** Relance unique après 14 jours sans connexion. Aucune donnée de CV. */

export const INACTIVITY_NUDGE_TYPE = 'relance_14j';
export const INACTIVITY_DAYS = 14;
export const FOLLOW_UP_AFTER_DAYS = 7;
export const PARIS_TIME_ZONE = 'Europe/Paris';

const ACTIVE_STATUSES = new Set(['to_apply', 'pending', 'followed_up', 'interview']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type NudgeApplication = {
  status: string;
  applicationDate?: string | null;
  createdAt?: string | null;
  lastRelanceAt?: string | null;
  interviewDate?: string | null;
};

export type NudgeNextStep = {
  kind: 'entretien' | 'relance';
  /** JJ/MM */
  label: string;
};

export type NudgeSnapshot = {
  hasApplications: boolean;
  inProgress: number;
  toFollowUp: number;
  nextStep: NudgeNextStep | null;
};

export function parisHour(now: Date): number {
  const hour = new Intl.DateTimeFormat('en-GB', {
    timeZone: PARIS_TIME_ZONE,
    hour: '2-digit',
    hourCycle: 'h23',
  })
    .formatToParts(now)
    .find((part) => part.type === 'hour')?.value;
  const value = Number(hour ?? '0');
  return value === 24 ? 0 : value;
}

/** Envoi autorisé de 9h00 inclus à 19h00 exclus, heure de Paris. */
export function isWithinParisSendWindow(now: Date): boolean {
  const hour = parisHour(now);
  return hour >= 9 && hour < 19;
}

export function parisCalendarDate(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: PARIS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function isValidEmail(email: string): boolean {
  const value = email.trim();
  if (value.length < 3 || value.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function calendarDaysAgo(dateStr: string, todayIso: string): number {
  const day = dateStr.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{4}-\d{2}-\d{2}$/.test(todayIso)) return 0;
  const start = Date.parse(`${day}T00:00:00Z`);
  const today = Date.parse(`${todayIso}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(today)) return 0;
  return Math.floor((today - start) / 86400000);
}

function addCalendarDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.slice(0, 10).split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  const mm = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(utc.getUTCDate()).padStart(2, '0');
  return `${utc.getUTCFullYear()}-${mm}-${dd}`;
}

export function formatDayMonth(isoDate: string): string {
  const [, month, day] = isoDate.slice(0, 10).split('-');
  return `${day}/${month}`;
}

function referenceDate(app: NudgeApplication): string | null {
  return app.lastRelanceAt || app.applicationDate || app.createdAt || null;
}

function needsFollowUp(app: NudgeApplication, todayIso: string): boolean {
  if (app.status !== 'pending' && app.status !== 'followed_up') return false;
  const ref = referenceDate(app);
  if (!ref) return false;
  return calendarDaysAgo(ref, todayIso) >= FOLLOW_UP_AFTER_DAYS;
}

export function buildNudgeSnapshot(applications: NudgeApplication[], todayIso: string): NudgeSnapshot {
  let inProgress = 0;
  let toFollowUp = 0;
  let nextInterview: string | null = null;
  let nextRelance: string | null = null;

  for (const app of applications) {
    if (ACTIVE_STATUSES.has(app.status)) inProgress += 1;
    if (needsFollowUp(app, todayIso)) {
      toFollowUp += 1;
      const ref = referenceDate(app);
      if (ref) {
        const due = addCalendarDays(ref, FOLLOW_UP_AFTER_DAYS);
        if (!nextRelance || due < nextRelance) nextRelance = due;
      }
    }
    if (app.status === 'interview' && app.interviewDate) {
      const day = app.interviewDate.slice(0, 10);
      if (day >= todayIso && (!nextInterview || day < nextInterview)) nextInterview = day;
    }
  }

  const nextStep: NudgeNextStep | null = nextInterview
    ? { kind: 'entretien', label: formatDayMonth(nextInterview) }
    : nextRelance
      ? { kind: 'relance', label: formatDayMonth(nextRelance) }
      : null;

  return {
    hasApplications: applications.length > 0,
    inProgress,
    toFollowUp,
    nextStep,
  };
}

/** Vrai si une relance a déjà été envoyée pour la période d’inactivité en cours. */
export function alreadyNudgedForPeriod(nudgeSentAt: string | null | undefined, lastConnectionAt: string): boolean {
  if (!nudgeSentAt) return false;
  const sent = Date.parse(nudgeSentAt);
  const seen = Date.parse(lastConnectionAt);
  if (Number.isNaN(sent) || Number.isNaN(seen)) return false;
  return sent >= seen;
}

export function plainFirstName(value: string | null | undefined): string {
  return (value ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"]/g, (char) => {
    if (char === '&') return '&amp;';
    if (char === '<') return '&lt;';
    if (char === '>') return '&gt;';
    return '&quot;';
  });
}

export function buildNudgeSubject(firstName: string): string {
  const name = plainFirstName(firstName);
  if (!name) return 'Votre alternance n’attend que vous';
  return `${name}, votre alternance n’attend que vous`;
}

export function nudgeStatusLines(snapshot: NudgeSnapshot): string[] {
  const lines: string[] = [];
  if (snapshot.inProgress > 0) {
    lines.push(
      snapshot.inProgress === 1
        ? '1 candidature en cours'
        : `${snapshot.inProgress} candidatures en cours`
    );
  }
  if (snapshot.toFollowUp > 0) {
    lines.push(snapshot.toFollowUp === 1 ? '1 à relancer' : `${snapshot.toFollowUp} à relancer`);
  }
  if (snapshot.nextStep) {
    lines.push(`Prochaine étape : ${snapshot.nextStep.kind} le ${snapshot.nextStep.label}`);
  }
  return lines;
}

export function joinAppPath(base: string, path: string): string {
  const root = base.replace(/\/+$/, '');
  const suffix = path.startsWith('/') ? path : `/${path}`;
  return `${root}${suffix}`;
}

export function buildNudgeHtml(input: {
  firstName: string;
  snapshot: NudgeSnapshot;
  appUrl: string;
  unsubscribeUrl: string | null;
}): string {
  const name = plainFirstName(input.firstName);
  const greeting = name ? `Bonjour ${escapeHtml(name)},` : 'Bonjour,';
  const lines = nudgeStatusLines(input.snapshot);
  const statusBlock = input.snapshot.hasApplications
    ? lines.length > 0
      ? `<p style="margin: 0 0 8px 0; font-size: 15px; color: #334155; line-height: 1.6;">Voici où vous en étiez :</p>
              <ul style="margin: 0 0 20px 0; padding-left: 20px; font-size: 15px; color: #334155; line-height: 1.7;">
                ${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}
              </ul>
              <p style="margin: 0 0 24px 0; font-size: 15px; color: #334155; line-height: 1.6;">Quelques minutes suffisent pour remettre votre suivi à jour.</p>`
      : `<p style="margin: 0 0 24px 0; font-size: 15px; color: #334155; line-height: 1.6;">Quelques minutes suffisent pour remettre votre suivi à jour.</p>`
    : `<p style="margin: 0 0 24px 0; font-size: 15px; color: #334155; line-height: 1.6;">Vous n’avez pas encore de candidature enregistrée. Ajouter une première offre suffit pour commencer le suivi.</p>`;

  const unsubscribe = input.unsubscribeUrl
    ? `<p style="margin: 16px 0 0 0; font-size: 12px; color: #94a3b8; line-height: 1.5;">
                <a href="${escapeHtml(input.unsubscribeUrl)}" style="color: #64748b; text-decoration: underline;">Ne plus recevoir ces relances</a>
              </p>`
    : '';

  return `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin: 0; padding: 0; background-color: #e2e8f0; font-family: 'Segoe UI', Arial, Helvetica, sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #e2e8f0;">
    <tr>
      <td align="center" style="padding: 32px 16px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 520px; margin: 0 auto;">
          <tr>
            <td style="background-color: #ffffff; border-radius: 12px 12px 0 0; padding: 28px 24px; text-align: center; border-bottom: 3px solid #0ea5e9;">
              <p style="margin: 0; font-size: 20px; font-weight: 700; color: #0f172a;">AlternanceTracker</p>
            </td>
          </tr>
          <tr>
            <td style="background-color: #ffffff; padding: 32px 24px 28px 24px;">
              <p style="margin: 0 0 16px 0; font-size: 15px; color: #334155; line-height: 1.6;">${greeting}</p>
              <p style="margin: 0 0 16px 0; font-size: 15px; color: #334155; line-height: 1.6;">Ça fait quelques jours qu’on ne vous a pas vu par ici, et on voulait simplement prendre de vos nouvelles. Chercher une alternance, c’est un vrai marathon : c’est normal de lever un peu le pied de temps en temps.</p>
              ${statusBlock}
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td align="center" style="padding: 0 0 8px 0;">
                    <a href="${escapeHtml(input.appUrl)}" target="_blank" rel="noopener" style="display: inline-block; padding: 16px 32px; background-color: #0ea5e9; color: #ffffff; font-size: 15px; font-weight: 600; text-decoration: none; border-radius: 10px;">Reprendre où j’en étais</a>
                  </td>
                </tr>
              </table>
              <p style="margin: 24px 0 0 0; font-size: 15px; color: #334155; line-height: 1.6;">On croit en vous !<br />L’équipe AlternanceTracker</p>
              ${unsubscribe}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(value: string): Uint8Array | null {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  const pad = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4));
  try {
    const binary = atob(padded + pad);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hmac(secret: string, userId: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`relance_14j:${userId}`));
  return bytesToBase64Url(new Uint8Array(signature));
}

export async function signUnsubscribeToken(userId: string, secret: string): Promise<string> {
  const signature = await hmac(secret, userId);
  return `${userId}.${signature}`;
}

export async function verifyUnsubscribeToken(token: string, secret: string): Promise<string | null> {
  const separator = token.indexOf('.');
  if (separator <= 0) return null;
  const userId = token.slice(0, separator);
  const signature = token.slice(separator + 1);
  if (!UUID_RE.test(userId) || !signature || !secret) return null;
  const expected = await hmac(secret, userId);
  const providedBytes = base64UrlToBytes(signature);
  const expectedBytes = base64UrlToBytes(expected);
  if (!providedBytes || !expectedBytes || providedBytes.length !== expectedBytes.length) return null;
  return safeEqual(signature, expected) ? userId : null;
}
