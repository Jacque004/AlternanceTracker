-- Recherche d'offres insensible aux accents.
-- La même table de caractères est reproduite dans foldSearch() (TypeScript).

CREATE OR REPLACE FUNCTION public.fold_search(value text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = pg_catalog
AS $$
  SELECT translate(
    lower(coalesce(value, '')),
    'àáâäãåçéèêëíìîïñóòôöõúùûüýÿœæ',
    'aaaaaaceeeeiiiinooooouuuuyyoa'
  );
$$;

COMMENT ON FUNCTION public.fold_search(text) IS
  'Minuscules sans accent, pour rapprocher « Développeur » et « developpeur ».';

REVOKE ALL ON FUNCTION public.fold_search(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fold_search(text) FROM anon, authenticated;

ALTER TABLE public.job_offers
  ADD COLUMN IF NOT EXISTS title_folded text
    GENERATED ALWAYS AS (public.fold_search(title)) STORED,
  ADD COLUMN IF NOT EXISTS company_name_folded text
    GENERATED ALWAYS AS (public.fold_search(company_name)) STORED,
  ADD COLUMN IF NOT EXISTS description_folded text
    GENERATED ALWAYS AS (public.fold_search(description)) STORED,
  ADD COLUMN IF NOT EXISTS domain_folded text
    GENERATED ALWAYS AS (public.fold_search(domain)) STORED,
  ADD COLUMN IF NOT EXISTS location_folded text
    GENERATED ALWAYS AS (public.fold_search(location)) STORED;

COMMENT ON COLUMN public.job_offers.title_folded IS 'Titre en minuscules sans accent, pour la recherche et les alertes.';
COMMENT ON COLUMN public.job_offers.location_folded IS 'Lieu en minuscules sans accent, pour la recherche et les alertes.';
