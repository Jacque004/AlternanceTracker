-- Empêche un utilisateur de se nommer administrateur, retire la politique
-- d'insertion toujours vraie, et enlève les droits du rôle anonyme.

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
REVOKE ALL ON SCHEMA private FROM anon;

-- ---------------------------------------------------------------------------
-- 1) is_admin ne change que via admin_set_user_admin
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.protect_user_is_admin()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_setting('app.allow_is_admin_change', true) = '1' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.is_admin := false;
    RETURN NEW;
  END IF;

  IF NEW.is_admin IS DISTINCT FROM OLD.is_admin THEN
    RAISE EXCEPTION 'Modification du rôle administrateur interdite'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.protect_user_is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.protect_user_is_admin() TO authenticated, service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_auth_admin') THEN
    GRANT EXECUTE ON FUNCTION private.protect_user_is_admin() TO supabase_auth_admin;
  END IF;
END $$;

DROP TRIGGER IF EXISTS users_protect_is_admin ON public.users;
CREATE TRIGGER users_protect_is_admin
  BEFORE INSERT OR UPDATE OF is_admin ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION private.protect_user_is_admin();

CREATE OR REPLACE FUNCTION public.admin_set_user_admin(
  p_user_id uuid,
  p_make_admin boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  admin_count int;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Accès refusé : droits administrateur requis'
      USING ERRCODE = '42501';
  END IF;

  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Utilisateur invalide';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'Utilisateur introuvable';
  END IF;

  IF auth.uid() = p_user_id AND p_make_admin = false THEN
    RAISE EXCEPTION 'Vous ne pouvez pas retirer vos propres droits administrateur';
  END IF;

  IF p_make_admin = false THEN
    SELECT count(*)::int INTO admin_count FROM public.users WHERE is_admin = true;
    IF admin_count <= 1 AND EXISTS (
      SELECT 1 FROM public.users WHERE id = p_user_id AND is_admin = true
    ) THEN
      RAISE EXCEPTION 'Impossible de retirer le dernier administrateur';
    END IF;
  END IF;

  PERFORM set_config('app.allow_is_admin_change', '1', true);

  UPDATE public.users
  SET is_admin = p_make_admin, updated_at = now()
  WHERE id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_user_admin(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_admin(uuid, boolean) TO authenticated, service_role;

-- La politique d'insertion « by email » était toujours vraie : les deux côtés
-- de la comparaison pointaient vers auth.users.
DROP POLICY IF EXISTS "Users can insert own profile by email" ON public.users;

DROP POLICY IF EXISTS "Users can insert own profile" ON public.users;
CREATE POLICY "Users can insert own profile"
  ON public.users
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = id AND is_admin = false);

DROP POLICY IF EXISTS "Users can update own profile" ON public.users;
CREATE POLICY "Users can update own profile"
  ON public.users
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

-- Le trigger ci-dessus est le verrou. Ces droits empêchent en plus le rôle
-- connecté d'écrire is_admin, tant qu'on ne lui redonne pas UPDATE sur toute la table.
-- Le propriétaire (fonctions SECURITY DEFINER) conserve le droit.
REVOKE INSERT, UPDATE ON TABLE public.users FROM authenticated, anon;
GRANT UPDATE (
  first_name,
  last_name,
  school,
  formation,
  study_year,
  alternance_rhythm,
  desired_start_date,
  linkedin_url,
  weekly_summary_enabled,
  reminder_emails_enabled,
  applications_goal,
  privacy_policy_accepted_at,
  terms_accepted_at,
  marketing_emails_consent,
  avatar_url,
  in_app_notifications_enabled,
  preferred_location,
  preferred_domain,
  preferred_education_level,
  privacy_policy_version,
  terms_version,
  minimum_age_confirmed_at,
  last_seen_at,
  onboarding_completed_at,
  inactivity_nudge_unsubscribed
) ON TABLE public.users TO authenticated;

GRANT INSERT (
  id,
  email,
  first_name,
  last_name,
  school,
  formation,
  study_year,
  alternance_rhythm,
  desired_start_date,
  linkedin_url,
  weekly_summary_enabled,
  reminder_emails_enabled,
  applications_goal,
  privacy_policy_accepted_at,
  terms_accepted_at,
  marketing_emails_consent,
  avatar_url,
  in_app_notifications_enabled,
  preferred_location,
  preferred_domain,
  preferred_education_level,
  privacy_policy_version,
  terms_version,
  minimum_age_confirmed_at,
  onboarding_completed_at,
  inactivity_nudge_unsubscribed
) ON TABLE public.users TO authenticated;

-- ---------------------------------------------------------------------------
-- 2) Le rôle anonyme ne doit plus avoir de droits sur les tables publiques
-- ---------------------------------------------------------------------------
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon;

REVOKE ALL ON FUNCTION public.admin_save_onboarding_steps(jsonb) FROM anon;
REVOKE ALL ON FUNCTION private.enforce_job_alert_limit() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.enforce_job_alert_limit() TO authenticated, service_role;
