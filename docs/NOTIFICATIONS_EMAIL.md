# Rappels et résumé hebdo par email

Ce guide explique comment activer l’envoi d’emails pour les **rappels** (relances, entretiens à venir) et le **résumé hebdomadaire**, en s’appuyant sur la structure déjà en place (préférences dans le profil, colonnes en base).

## Vue d’ensemble

| Fonctionnalité | Edge Function | Déclencheur suggéré | Contenu |
|----------------|---------------|---------------------|---------|
| **Rappels** (relances + entretiens + alertes ~30 min / ~5 min) | `send-reminders` | **Souvent** (ex. toutes les 5 min) | Relances (≥ 7 jours), entretiens aujourd’hui/demain, rappels juste avant l’heure d’entretien |
| **Résumé hebdo** | `send-weekly-summary` | Hebdo (ex. lundi 8h) | Stats + nouvelles candidatures + relances à faire |
| **Alertes d’offres** | `send-job-alerts` | Dès qu’une offre est collectée, plus un passage de secours toutes les 15 min | E-mail immédiat pour chaque recherche enregistrée sur Offres |
| **Relance après 14 jours** | `send-inactivity-nudge` | Une fois par jour, 8h UTC (9h ou 10h à Paris) | Un seul e-mail par période sans connexion, entre 9h et 19h heure de Paris |

Les utilisateurs activent/désactivent les rappels, le résumé et la relance après 14 jours dans **Mon espace → Notifications**. Les alertes d’offres se créent sur **Offres** : elles envoient un e-mail dès qu’une nouvelle annonce correspond à la recherche. Les offres déjà en ligne au moment de la création ne sont pas renvoyées.

---

## 1. Fournisseur d’emails : Resend

[Resend](https://resend.com) est utilisé ici (gratuit jusqu’à 3 000 emails/mois). Vous pouvez le remplacer par SendGrid, Mailgun, etc.

1. Créer un compte sur [resend.com](https://resend.com).
2. **API Keys** : créer une clé API et la noter.
3. **Domaine** : ajouter et vérifier un domaine (ou utiliser `onboarding@resend.dev` en test).
4. Variables d’environnement pour les Edge Functions :
   - **Dashboard Supabase** → Project Settings → Edge Functions → **Secrets**
   - Ajouter :
     - `RESEND_API_KEY` = votre clé Resend (obligatoire pour envoyer les emails)
     - `CRON_SECRET` = une chaîne aléatoire longue (pour sécuriser l’appel par le cron)
     - `FROM_EMAIL` = ex. `AlternanceTracker <notifications@votredomaine.com>` (optionnel ; défaut : `onboarding@resend.dev` en test)

---

## 2. Edge Functions

Les fonctions d’envoi sont :

- **`send-reminders`**  
  - Lit les utilisateurs avec `reminder_emails_enabled = true`.  
  - Pour chacun : relances (en attente depuis ≥ 7 jours, avec contrôle `relance_reminder_sent_at`), entretiens aujourd’hui/demain, et si l’heure d’entretien est renseignée des alertes **~30 min** et **~5 min** avant (d’où la nécessité d’un cron **fréquent**, pas seulement hebdomadaire).  
  - Envoie un email par utilisateur et par passage du job lorsqu’il y a au moins un élément à signaler (Resend).

- **`send-weekly-summary`**  
  - Lit les utilisateurs avec `weekly_summary_enabled = true`.  
  - Pour chacun : stats (total, par statut), dernières candidatures, nombre de relances à faire.  
  - Envoie un email de résumé par utilisateur (Resend).

- **`send-inactivity-nudge`**
  - Lit les comptes vérifiés, avec un e-mail valide, dont la dernière connexion (`last_seen_at`, ou la création du profil si elle n’a jamais eu lieu) date d’au moins 14 jours.
  - Ignore les comptes désabonnés (`inactivity_nudge_unsubscribed`).
  - N’envoie qu’un e-mail par période d’inactivité. La ligne `email_dispatches` (type `relance_14j`) et `inactivity_nudge_sent_at` bloquent un second passage. À la reconnexion, le marqueur est remis à zéro.
  - N’envoie rien avant 9h ni à partir de 19h, heure de Paris. Un échec sur un compte est journalisé et n’arrête pas les autres.
  - Le message ne contient aucun texte de CV : uniquement des compteurs et, s’il y en a une, la prochaine étape (entretien ou relance).

- **`send-job-alerts`**
  - Lit les alertes actives (`job_alerts`).
  - Pour chacune : offres actives ajoutées après la création de l’alerte, pas encore signalées, qui correspondent au métier, au lieu et aux filtres.
  - Envoie un e-mail (Resend), note l’envoi dans `job_alert_deliveries`, et ajoute une notification dans la cloche si elle est activée.
  - `collect-job-offers` l’appelle dès qu’au moins une offre nouvelle a été enregistrée.

Ces fonctions :
- N’agissent que si l’en-tête `Authorization: Bearer <CRON_SECRET>` est correct (appel réservé au cron ou à un script).
- Utilisent le **service role** Supabase pour lire les données (RLS contourné pour le job).

Déploiement :

```bash
supabase functions deploy send-reminders
supabase functions deploy send-weekly-summary
supabase functions deploy send-job-alerts
supabase functions deploy collect-job-offers
supabase functions deploy send-inactivity-nudge
```

Le dépôt définit `verify_jwt = false` pour ces fonctions dans `supabase/config.toml` (appel réservé au cron avec `CRON_SECRET`). Sinon, déployez avec `--no-verify-jwt` à la place.

---

## 3. Planification (cron)

Deux options : **pg_cron** dans Supabase (recommandé) ou **cron externe** (GitHub Actions, Vercel Cron, etc.).

### Option A : pg_cron dans Supabase

1. Activer les extensions (une fois par projet) :

```sql
-- À exécuter dans l’éditeur SQL du Dashboard Supabase
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;
```

(Sur certains plans, `pg_cron` est déjà activé ou à activer via Dashboard → Database → Extensions.)

2. Stocker l’URL du projet et le secret dans le Vault (recommandé) ou les mettre en dur dans le job :
   - **Dashboard** → Project Settings → Database → Vault (ou Variables).
   - Ou utiliser directement l’URL de la fonction et `CRON_SECRET` dans le body/header (voir exemples ci-dessous).

3. Planifier les jobs. Exemple : **rappels toutes les 5 minutes (UTC)** pour couvrir les alertes avant entretien ; résumé hebdo une fois par semaine (ex. lundi 8h UTC — à adapter à votre fuseau).

```sql
-- Rappels : toutes les 5 minutes (UTC)
SELECT cron.schedule(
  'send-reminders-frequent',
  '*/5 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://VOTRE_PROJECT_REF.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.cron_secret', true)
    ),
    body := '{}'::jsonb
  ) AS request_id;
  $$
);

-- Résumé hebdo : lundi à 8h UTC
SELECT cron.schedule(
  'send-weekly-summary',
  '0 8 * * 1',
  $$
  SELECT net.http_post(
    url := 'https://VOTRE_PROJECT_REF.supabase.co/functions/v1/send-weekly-summary',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.cron_secret', true)
    ),
    body := '{}'::jsonb
  ) AS request_id;
  $$
);

-- Relance 14 jours : une fois par jour à 8h UTC (dans la fenêtre 9h–19h à Paris, été comme hiver)
SELECT cron.schedule(
  'send-inactivity-nudge',
  '0 8 * * *',
  $$
  SELECT net.http_post(
    url := 'https://VOTRE_PROJECT_REF.supabase.co/functions/v1/send-inactivity-nudge',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.cron_secret', true)
    ),
    body := '{}'::jsonb
  ) AS request_id;
  $$
);

-- Alertes d'offres : secours toutes les 15 minutes (la collecte les déclenche déjà)
SELECT cron.schedule(
  'send-job-alerts',
  '*/15 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://VOTRE_PROJECT_REF.supabase.co/functions/v1/send-job-alerts',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.cron_secret', true)
    ),
    body := '{}'::jsonb
  ) AS request_id;
  $$
);
```

Si vous ne utilisez pas le Vault, vous pouvez passer le secret en body et le lire dans la fonction, ou appeler depuis un cron externe qui envoie `Authorization: Bearer <CRON_SECRET>`.

Une alternative simple : le fichier **`supabase/migrations/007_cron_schedule_notifications.sql`** contient des exemples commentés. Décommentez les blocs, remplacez `VOTRE_PROJECT_REF` (réf. du projet Supabase) et `VOTRE_CRON_SECRET` par vos valeurs, puis exécutez le SQL dans l’éditeur Supabase.

### Option B : Cron externe

Appeler les Edge Functions en HTTP depuis un cron (GitHub Actions, Vercel, etc.) :

```bash
# Rappels (à appeler souvent, ex. toutes les 5 min, via cron externe)
curl -X POST "https://VOTRE_PROJECT_REF.supabase.co/functions/v1/send-reminders" \
  -H "Authorization: Bearer VOTRE_CRON_SECRET" \
  -H "Content-Type: application/json"

# Résumé hebdo (une fois par semaine)
curl -X POST "https://VOTRE_PROJECT_REF.supabase.co/functions/v1/send-weekly-summary" \
  -H "Authorization: Bearer VOTRE_CRON_SECRET" \
  -H "Content-Type: application/json"

# Alertes d'offres (secours, ex. toutes les 15 min ; la collecte les déclenche déjà)
curl -X POST "https://VOTRE_PROJECT_REF.supabase.co/functions/v1/send-job-alerts" \
  -H "Authorization: Bearer VOTRE_CRON_SECRET" \
  -H "Content-Type: application/json"

# Relance 14 jours (une fois par jour, entre 9h et 19h heure de Paris)
curl -X POST "https://VOTRE_PROJECT_REF.supabase.co/functions/v1/send-inactivity-nudge" \
  -H "Authorization: Bearer VOTRE_CRON_SECRET" \
  -H "Content-Type: application/json"
```

Remplacer `VOTRE_PROJECT_REF` et `VOTRE_CRON_SECRET` par les valeurs réelles (secret = celui défini dans les secrets des Edge Functions).

---

## 4. Résumé des étapes

1. **Resend** : compte, clé API, domaine (ou email de test).
2. **Secrets Supabase** : `RESEND_API_KEY`, `CRON_SECRET`, `FROM_EMAIL`.
3. **Déployer** les Edge Functions `send-reminders`, `send-weekly-summary`, `send-job-alerts`, `collect-job-offers` et `send-inactivity-nudge`.
4. **Appliquer** les migrations, dont `20261023111826_job_alerts.sql` et `033_inactivity_nudge.sql`.
5. **Planifier** :
   - soit avec pg_cron + pg_net (migration ou SQL manuel),
   - soit avec un cron externe qui envoie `Authorization: Bearer <CRON_SECRET>`.

Après cela, les utilisateurs qui ont coché les options dans **Mon espace → Notifications** recevront les rappels et/ou le résumé hebdo par email. Ceux qui ont créé une alerte sur **Offres** reçoivent un e-mail dès qu’une nouvelle offre correspond.

---

## 5. Comptes inactifs (RGPD)

La fonction `purge-inactive-accounts` envoie un e-mail 30 jours avant la suppression, puis supprime les comptes qui n’ont pas été ouverts depuis 24 mois et qui ont accepté la politique décrivant cette règle.

Tant que cette tâche n’est pas planifiée sur le projet (une fois par mois), la durée de 24 mois annoncée dans la politique ne s’applique pas toute seule.

Sans `RESEND_API_KEY`, elle ne supprime personne.

```bash
supabase functions deploy purge-inactive-accounts
```

Planification suggérée : une fois par mois, avec le même `CRON_SECRET` que les autres tâches.

```sql
-- SELECT cron.schedule(
--   'purge-inactive-accounts',
--   '0 3 1 * *',
--   $$
--   SELECT net.http_post(
--     url := 'https://VOTRE_PROJECT_REF.supabase.co/functions/v1/purge-inactive-accounts',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'Authorization', 'Bearer VOTRE_CRON_SECRET'
--     ),
--     body := '{}'::jsonb
--   ) AS request_id;
--   $$
-- );
```

Secret optionnel : `APP_URL` (lien placé dans l’e-mail d’avertissement).

