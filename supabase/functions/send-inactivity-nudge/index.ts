// Relance unique des comptes inactifs depuis 14 jours.
// Cron : Authorization: Bearer CRON_SECRET. Désabonnement : ?token=
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  INACTIVITY_NUDGE_TYPE,
  buildNudgeHtml,
  buildNudgeSnapshot,
  buildNudgeSubject,
  isValidEmail,
  isWithinParisSendWindow,
  joinAppPath,
  parisCalendarDate,
  signUnsubscribeToken,
  verifyUnsubscribeToken,
  type NudgeApplication,
} from '../_shared/inactivityNudge.ts';

const CRON_SECRET = Deno.env.get('CRON_SECRET') ?? '';
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') ?? '';
const FROM_EMAIL = Deno.env.get('FROM_EMAIL') || 'AlternanceTracker <onboarding@resend.dev>';
const APP_URL = Deno.env.get('APP_URL') || 'https://jacque004.github.io/AlternanceTracker/';

const JSON_HEADERS = { 'Content-Type': 'application/json' };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

function htmlPage(title: string, message: string, status = 200): Response {
  const safeTitle = title.replace(/[&<>]/g, '');
  const safeMessage = message.replace(/[&<>]/g, '');
  return new Response(
    `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${safeTitle}</title></head><body style="font-family:sans-serif;padding:32px;color:#0f172a;"><h1 style="font-size:20px;">${safeTitle}</h1><p>${safeMessage}</p></body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

function appReturnUrl(): string {
  try {
    const url = new URL(APP_URL);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      return 'https://jacque004.github.io/AlternanceTracker/applications';
    }
    return joinAppPath(url.toString(), '/applications');
  } catch {
    return 'https://jacque004.github.io/AlternanceTracker/applications';
  }
}

async function sendEmail(
  to: string,
  subject: string,
  html: string,
  unsubscribeUrl: string
): Promise<boolean> {
  if (!RESEND_API_KEY) return false;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: FROM_EMAIL,
      to: [to],
      subject,
      html,
      headers: {
        'List-Unsubscribe': `<${unsubscribeUrl}>`,
      },
    }),
  });
  if (!res.ok) {
    console.error('Resend error', res.status);
    return false;
  }
  return true;
}

async function unsubscribe(admin: SupabaseClient, token: string): Promise<Response> {
  const userId = await verifyUnsubscribeToken(token, CRON_SECRET);
  if (!userId) return htmlPage('Lien invalide', 'Ce lien de désabonnement n’est pas valable.', 400);
  const { error } = await admin
    .from('users')
    .update({ inactivity_nudge_unsubscribed: true })
    .eq('id', userId);
  if (error) {
    console.error('Unsubscribe update failed');
    return htmlPage('Désabonnement impossible', 'Réessayez dans un moment, ou coupez la relance dans Mon espace.', 500);
  }
  return htmlPage(
    'C’est noté',
    'Vous ne recevrez plus l’e-mail de relance après une pause. Vous pouvez le réactiver dans Mon espace, section Notifications.'
  );
}

type Candidate = {
  id: string;
  email: string;
  first_name: string | null;
  last_connection_at: string;
};

async function markDispatch(admin: SupabaseClient, claimId: string, status: 'sent' | 'failed'): Promise<void> {
  const { error } = await admin.from('email_dispatches').update({ status }).eq('id', claimId);
  if (error) console.error('Dispatch status update failed', status);
}

serve(async (req) => {
  const url = new URL(req.url);
  const token = url.searchParams.get('token');

  if (!CRON_SECRET) return json({ error: 'Unauthorized' }, 401);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) return json({ error: 'Configuration manquante' }, 500);
  const admin = createClient(supabaseUrl, serviceKey);

  if (token && (req.method === 'GET' || req.method === 'POST')) {
    return unsubscribe(admin, token);
  }

  if (req.headers.get('Authorization') !== `Bearer ${CRON_SECRET}`) {
    return json({ error: 'Unauthorized' }, 401);
  }

  const now = new Date();
  if (!isWithinParisSendWindow(now)) {
    return json({ ok: true, sent: 0, failed: 0, skipped: 'outside_paris_window' });
  }

  if (!RESEND_API_KEY) {
    return json({ ok: true, sent: 0, failed: 0, skipped: 'RESEND_API_KEY absente' });
  }

  const { data: candidates, error: listError } = await admin.rpc('list_inactivity_nudge_candidates');
  if (listError) {
    console.error('Candidate list failed');
    return json({ error: 'Lecture impossible' }, 500);
  }

  const today = parisCalendarDate(now);
  const returnUrl = appReturnUrl();
  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const row of (candidates ?? []) as Candidate[]) {
    let claimId: string | null = null;
    try {
      if (!row?.id || !isValidEmail(row.email ?? '') || !row.last_connection_at) {
        skipped += 1;
        continue;
      }

      const { data: claimed, error: claimError } = await admin.rpc('claim_inactivity_nudge', {
        p_user_id: row.id,
        p_anchor: row.last_connection_at,
      });
      if (claimError || !claimed) {
        if (claimError) console.error('Claim failed');
        skipped += 1;
        continue;
      }
      claimId = String(claimed);

      const { data: applications, error: appsError } = await admin
        .from('applications')
        .select('status, application_date, created_at, last_relance_at, interview_date')
        .eq('user_id', row.id);

      if (appsError) {
        console.error('Applications read failed');
        await markDispatch(admin, claimId, 'failed');
        failed += 1;
        continue;
      }

      const snapshot = buildNudgeSnapshot(
        (applications ?? []).map(
          (app): NudgeApplication => ({
            status: String(app.status ?? ''),
            applicationDate: app.application_date,
            createdAt: app.created_at,
            lastRelanceAt: app.last_relance_at,
            interviewDate: app.interview_date,
          })
        ),
        today
      );

      const { data: preference, error: preferenceError } = await admin
        .from('users')
        .select('inactivity_nudge_unsubscribed')
        .eq('id', row.id)
        .maybeSingle();
      if (preferenceError || preference?.inactivity_nudge_unsubscribed) {
        await markDispatch(admin, claimId, 'failed');
        if (preference?.inactivity_nudge_unsubscribed) skipped += 1;
        else failed += 1;
        continue;
      }

      const unsubscribeUrl = `${supabaseUrl}/functions/v1/send-inactivity-nudge?token=${encodeURIComponent(
        await signUnsubscribeToken(row.id, CRON_SECRET)
      )}`;
      const html = buildNudgeHtml({
        firstName: row.first_name ?? '',
        snapshot,
        appUrl: returnUrl,
        unsubscribeUrl,
      });
      const subject = buildNudgeSubject(row.first_name ?? '');
      const ok = await sendEmail(row.email, subject, html, unsubscribeUrl);

      if (!ok) {
        await markDispatch(admin, claimId, 'failed');
        failed += 1;
        continue;
      }

      await markDispatch(admin, claimId, 'sent');
      const { error: markError } = await admin
        .from('users')
        .update({ inactivity_nudge_sent_at: new Date().toISOString() })
        .eq('id', row.id)
        .eq('inactivity_nudge_unsubscribed', false);
      if (markError) console.error('Nudge marker update failed');
      sent += 1;
    } catch (error) {
      console.error('Nudge user failed', error instanceof Error ? error.name : 'error');
      if (claimId) await markDispatch(admin, claimId, 'failed');
      failed += 1;
    }
  }

  return json({ ok: true, type: INACTIVITY_NUDGE_TYPE, sent, failed, skipped });
});
