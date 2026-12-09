-- Relance unique après 14 jours sans connexion.
-- last_seen_at existe déjà : c'est la dernière connexion (ouverture de session).
-- Aucune donnée de CV dans le journal.

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS inactivity_nudge_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS inactivity_nudge_unsubscribed BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.users.last_seen_at IS
  'Dernière connexion : ouverture d''une session dans l''application. Sert à la relance à 14 jours et à la suppression pour inactivité.';
COMMENT ON COLUMN public.users.inactivity_nudge_sent_at IS
  'Date de la dernière relance d''inactivité (relance_14j). Remise à zéro quand last_seen_at avance.';
COMMENT ON COLUMN public.users.inactivity_nudge_unsubscribed IS
  'Désabonné des relances d''inactivité. Aucun e-mail relance_14j n''est envoyé si vrai.';

CREATE INDEX IF NOT EXISTS idx_users_inactivity_nudge_due
  ON public.users (last_seen_at)
  WHERE inactivity_nudge_unsubscribed = false;

-- La reconnexion remet le marqueur « relancé » à zéro.
-- Fonction dans private : un SECURITY DEFINER du schéma public serait appelable par l'API.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.reset_inactivity_nudge_on_return()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.last_seen_at IS NOT NULL
     AND NEW.last_seen_at IS DISTINCT FROM OLD.last_seen_at
     AND (OLD.last_seen_at IS NULL OR NEW.last_seen_at > OLD.last_seen_at) THEN
    NEW.inactivity_nudge_sent_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS users_reset_inactivity_nudge ON public.users;
CREATE TRIGGER users_reset_inactivity_nudge
  BEFORE UPDATE OF last_seen_at ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION private.reset_inactivity_nudge_on_return();

REVOKE ALL ON FUNCTION private.reset_inactivity_nudge_on_return() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.reset_inactivity_nudge_on_return() TO authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.email_dispatches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  email_type TEXT NOT NULL,
  status TEXT NOT NULL,
  anchor_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT email_dispatches_type_check CHECK (email_type = 'relance_14j'),
  CONSTRAINT email_dispatches_status_check CHECK (status IN ('pending', 'sent', 'failed'))
);

COMMENT ON TABLE public.email_dispatches IS
  'Journal des e-mails de relance : utilisateur, date, type, statut. Aucune donnée de CV.';
COMMENT ON COLUMN public.email_dispatches.anchor_at IS
  'Dernière connexion au moment de la tentative. Une seule relance réussie par période.';

CREATE INDEX IF NOT EXISTS idx_email_dispatches_user_occurred
  ON public.email_dispatches (user_id, occurred_at DESC);

-- Une ligne pending ou sent bloque un second envoi pour la même période.
CREATE UNIQUE INDEX IF NOT EXISTS email_dispatches_relance_14j_once
  ON public.email_dispatches (user_id, anchor_at)
  WHERE email_type = 'relance_14j' AND status IN ('pending', 'sent');

ALTER TABLE public.email_dispatches ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.email_dispatches FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.email_dispatches TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.email_dispatches TO service_role;

DROP POLICY IF EXISTS "Users can view own email dispatches" ON public.email_dispatches;
CREATE POLICY "Users can view own email dispatches"
  ON public.email_dispatches
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- Candidats : compte vérifié, e-mail présent, inactif depuis 14 jours, pas désabonné,
-- pas déjà relancé depuis la dernière connexion.
CREATE OR REPLACE FUNCTION public.list_inactivity_nudge_candidates()
RETURNS TABLE (
  id uuid,
  email text,
  first_name text,
  last_connection_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT
    u.id,
    u.email,
    u.first_name,
    COALESCE(u.last_seen_at, u.created_at) AS last_connection_at
  FROM public.users u
  INNER JOIN auth.users au ON au.id = u.id
  WHERE au.email_confirmed_at IS NOT NULL
    AND u.inactivity_nudge_unsubscribed = false
    AND u.email IS NOT NULL
    AND btrim(u.email) <> ''
    AND char_length(u.email) <= 254
    AND u.email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    AND COALESCE(u.last_seen_at, u.created_at) <= NOW() - INTERVAL '14 days'
    AND (
      u.inactivity_nudge_sent_at IS NULL
      OR u.inactivity_nudge_sent_at < COALESCE(u.last_seen_at, u.created_at)
    )
  ORDER BY COALESCE(u.last_seen_at, u.created_at) ASC
  LIMIT 200;
$$;

-- Réserve l'envoi. NULL si déjà pris, plus éligible, ou hors critères.
CREATE OR REPLACE FUNCTION public.claim_inactivity_nudge(p_user_id uuid, p_anchor timestamptz)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  claim_id uuid;
BEGIN
  UPDATE public.email_dispatches
  SET status = 'failed'
  WHERE user_id = p_user_id
    AND email_type = 'relance_14j'
    AND anchor_at = p_anchor
    AND status = 'pending'
    AND occurred_at < NOW() - INTERVAL '30 minutes';

  BEGIN
    INSERT INTO public.email_dispatches (user_id, email_type, status, anchor_at)
    SELECT p_user_id, 'relance_14j', 'pending', p_anchor
    WHERE EXISTS (
      SELECT 1
      FROM public.users u
      INNER JOIN auth.users au ON au.id = u.id
      WHERE u.id = p_user_id
        AND au.email_confirmed_at IS NOT NULL
        AND u.inactivity_nudge_unsubscribed = false
        AND u.email IS NOT NULL
        AND btrim(u.email) <> ''
        AND char_length(u.email) <= 254
        AND u.email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
        AND COALESCE(u.last_seen_at, u.created_at) = p_anchor
        AND COALESCE(u.last_seen_at, u.created_at) <= NOW() - INTERVAL '14 days'
        AND (
          u.inactivity_nudge_sent_at IS NULL
          OR u.inactivity_nudge_sent_at < COALESCE(u.last_seen_at, u.created_at)
        )
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.email_dispatches d
      WHERE d.user_id = p_user_id
        AND d.email_type = 'relance_14j'
        AND d.anchor_at = p_anchor
        AND d.status IN ('pending', 'sent')
    )
    RETURNING id INTO claim_id;
  EXCEPTION
    WHEN unique_violation THEN
      claim_id := NULL;
  END;

  RETURN claim_id;
END;
$$;

REVOKE ALL ON FUNCTION public.list_inactivity_nudge_candidates() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_inactivity_nudge(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_inactivity_nudge_candidates() TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_inactivity_nudge(uuid, timestamptz) TO service_role;

-- Job quotidien, 8h00 UTC : 9h00 à Paris en hiver, 10h00 en été. Toujours dans la fenêtre 9h–19h.
-- La fonction refuse aussi tout envoi hors de cette fenêtre.
-- Remplacez VOTRE_PROJECT_REF et VOTRE_CRON_SECRET, extensions pg_cron et pg_net activées.
--
-- SELECT cron.schedule(
--   'send-inactivity-nudge',
--   '0 8 * * *',
--   $$
--   SELECT net.http_post(
--     url := 'https://VOTRE_PROJECT_REF.supabase.co/functions/v1/send-inactivity-nudge',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'Authorization', 'Bearer VOTRE_CRON_SECRET'
--     ),
--     body := '{}'::jsonb
--   ) AS request_id;
--   $$
-- );
-- SELECT cron.unschedule('send-inactivity-nudge');
