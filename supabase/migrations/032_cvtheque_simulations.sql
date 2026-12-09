-- Simulation CVthèque : recherches recruteur + score de visibilité par candidature.
-- Le texte du CV n'est pas stocké. offer_text est le texte de l'offre ciblée.

CREATE TABLE IF NOT EXISTS public.cvtheque_simulations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  application_id INTEGER NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  user_cv_id UUID REFERENCES public.user_cvs(id) ON DELETE SET NULL,
  cv_updated_at TIMESTAMPTZ,
  job_url TEXT,
  offer_text TEXT NOT NULL,
  result_json JSONB NOT NULL,
  score_visibilite INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cvtheque_simulations_application_key UNIQUE (application_id),
  CONSTRAINT cvtheque_simulations_score_range CHECK (score_visibilite >= 0 AND score_visibilite <= 100),
  CONSTRAINT cvtheque_simulations_offer_len CHECK (char_length(offer_text) BETWEEN 80 AND 14000),
  CONSTRAINT cvtheque_simulations_result_object CHECK (jsonb_typeof(result_json) = 'object')
);

CREATE INDEX IF NOT EXISTS idx_cvtheque_simulations_user
  ON public.cvtheque_simulations (user_id);

COMMENT ON TABLE public.cvtheque_simulations IS
  'Simulation de visibilité CVthèque rattachée à une candidature. Pas de texte de CV.';

DROP TRIGGER IF EXISTS update_cvtheque_simulations_updated_at ON public.cvtheque_simulations;
CREATE TRIGGER update_cvtheque_simulations_updated_at
  BEFORE UPDATE ON public.cvtheque_simulations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.cvtheque_simulations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own cvtheque simulations" ON public.cvtheque_simulations;
CREATE POLICY "Users can view own cvtheque simulations"
  ON public.cvtheque_simulations
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own cvtheque simulations" ON public.cvtheque_simulations;
CREATE POLICY "Users can insert own cvtheque simulations"
  ON public.cvtheque_simulations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.applications a
      WHERE a.id = application_id
        AND a.user_id = (SELECT auth.uid())
    )
    AND (
      user_cv_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.user_cvs c
        WHERE c.id = user_cv_id
          AND c.user_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS "Users can update own cvtheque simulations" ON public.cvtheque_simulations;
CREATE POLICY "Users can update own cvtheque simulations"
  ON public.cvtheque_simulations
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.applications a
      WHERE a.id = application_id
        AND a.user_id = (SELECT auth.uid())
    )
    AND (
      user_cv_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.user_cvs c
        WHERE c.id = user_cv_id
          AND c.user_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS "Users can delete own cvtheque simulations" ON public.cvtheque_simulations;
CREATE POLICY "Users can delete own cvtheque simulations"
  ON public.cvtheque_simulations
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

REVOKE ALL ON TABLE public.cvtheque_simulations FROM anon, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cvtheque_simulations TO authenticated;
GRANT ALL ON TABLE public.cvtheque_simulations TO service_role;
