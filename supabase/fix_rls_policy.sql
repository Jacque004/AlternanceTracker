-- Script pour corriger les politiques RLS pour permettre la création de profil
-- À exécuter dans Supabase SQL Editor

-- Ne pas recréer « Users can insert own profile by email » : la comparaison
-- se réécrivait en condition toujours vraie. La politique correcte est dans
-- la migration 034_protect_admin_role.sql.
DROP POLICY IF EXISTS "Users can insert own profile by email" ON users;

-- Vérifier que RLS est activé
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

-- Vérifier les politiques existantes
SELECT 
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE tablename = 'users';

