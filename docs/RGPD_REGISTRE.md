# Registre des traitements

Document interne (article 30 du RGPD). Il décrit les traitements réels d’AlternanceTracker. Il n’est pas publié sur le site. La page visible par les personnes est la politique de confidentialité, version `2026-12-11`.

Responsable : Jacques Philippe LOEMBA, personne physique, France (Île-de-France).
Contact : jacquesloemba@outlook.fr.
L’adresse postale du domicile n’est pas publiée. Elle est envoyée à toute personne qui la demande, et tenue à la disposition de la CNIL.

Aucun délégué à la protection des données n’est désigné.

## 1. Compte et suivi de candidature

| | |
| --- | --- |
| Personnes | Utilisateurs du service, 15 ans ou plus |
| Données | Nom, prénom, e-mail, mot de passe chiffré par Supabase, photo, école, formation, année, rythme, date de début, LinkedIn, préférences d’offres et d’e-mails, date de dernière ouverture, versions des documents acceptés |
| Finalité | Fournir le compte et le suivi demandé |
| Base | Exécution du service (article 6.1.b) |
| Destinataires | Responsable ; Supabase (base, authentification, photo, e-mails de compte) ; Google si connexion Google |
| Durée | Tant que le compte est ouvert. Sans ouverture pendant 24 mois : e-mail 30 jours avant, puis suppression, seulement si l’envoi d’e-mails est configuré et si la tâche mensuelle `purge-inactive-accounts` est planifiée |
| Sécurité | RLS par `user_id`, photo dans un bucket privé, session chiffrée |

## 2. CV, lettres, analyses, simulations, entretiens

| | |
| --- | --- |
| Données | Contenu du CV, lettres, analyses, texte d’offre, score et résultat de simulation CVthèque, préparation d’entretien |
| Finalité | Conserver et produire les documents demandés par la personne |
| Base | Exécution du service |
| Données sensibles | Non demandées. Si la personne en écrit dans son CV (santé, origine, opinions, syndicat), elles suivent le CV et peuvent partir vers l’IA lors d’une demande. Aucune autre finalité |
| Destinataires | Supabase. Google (Gemini) ou OpenAI, uniquement pour la demande en cours |
| Durée | Vie du compte, puis suppression en cascade avec le compte |
| Transfert | Voir la section Transferts |

## 3. E-mails de service

| | |
| --- | --- |
| Données | E-mail, prénom, contenu du message (rappels, résumé hebdomadaire, relance à 14 jours, alerte d’offre, avertissement avant suppression), journal d’envoi |
| Finalité | Messages liés à l’usage du service, que la personne peut couper dans Mon espace ou par le lien de la relance |
| Base | Intérêt légitime : ce sont des messages sur l’activité de la personne dans l’outil qu’elle a demandé, pas de la prospection. Le bilan est le suivant : la personne a un compte, le message parle de ses candidatures, il est peu fréquent, et l’opposition est immédiate sans perdre le compte. Aucun e-mail commercial n’est envoyé (`marketing_emails_consent` reste inutilisé et à faux) |
| Destinataire | Resend, lorsque la clé est configurée |
| Durée | Journal conservé avec le compte |

## 4. Clics sur les offres et administration

| | |
| --- | --- |
| Données | Identifiant de l’offre cliquée ; pour l’administration, nom, prénom, e-mail et rôle |
| Finalité | Statistiques internes de clics ; gestion des accès |
| Base | Intérêt légitime |
| Destinataires | Responsable, dans les limites décrites (pas de lecture des CV ni des lettres dans l’administration) |

## 5. Calendrier de rythme dans le navigateur

| | |
| --- | --- |
| Données | Réglages, et nom ou école seulement si la personne les saisit. Le lien partagé est construit dans le navigateur |
| Base | Exécution du service |
| Durée | Jusqu’à l’effacement des données du site, ou jusqu’à la suppression du compte depuis ce navigateur |
| Destinataire | GitHub Pages peut voir l’adresse IP quand la page du lien est ouverte |

## 6. Sous-traitants et transferts

Les données du compte sont stockées à Paris (`eu-west-3`). Les prestataires ci-dessous peuvent y accéder depuis les États-Unis ou un autre pays. Le transfert repose sur les clauses contractuelles types de leur contrat de sous-traitance (article 28). La preuve d’acceptation se conserve hors du dépôt git (PDF ou capture du compte).

| Prestataire | Rôle | Preuve à archiver |
| --- | --- | --- |
| Supabase | Base, authentification, fichiers, e-mails de compte | DPA accepté dans le compte du projet, région Paris |
| GitHub | Pages du site, journaux techniques pouvant contenir l’IP | DPA GitHub |
| Google | Connexion Google ; API Gemini pour les textes demandés | Projet Cloud avec facturation active. Journaux du projet non partagés avec Google. Durée des journaux : 55 jours au plus s’ils restent activés, ou désactivation dans AI Studio |
| OpenAI | Secours de génération | Option d’entraînement désactivée. Les appels envoient `store: false`. Conservation d’abus : jusqu’à 30 jours |
| Resend | E-mails de service | DPA Resend |

Une clé Gemini sans facturation ne doit pas être branchée : les conditions gratuites de Google peuvent permettre l’usage des textes pour améliorer ses produits.

## 7. Mesures qui restent manuelles

Ces points ne sont pas prouvés par le code. Tant qu’ils ne sont pas faits, le registre n’est pas à jour.

1. Planifier `purge-inactive-accounts` une fois par mois, avec le `CRON_SECRET` déjà utilisé pour les autres tâches. Sans cela, les comptes inactifs ne sont pas supprimés. La commande et le SQL sont dans `docs/NOTIFICATIONS_EMAIL.md`.
2. Archiver le contrat de sous-traitance de Supabase, GitHub, Google, OpenAI et Resend.
3. Vérifier que la clé Gemini est sur un projet facturé, et que les journaux ne sont pas partagés avec Google.
4. Vérifier que le compte OpenAI n’a pas activé le partage des contenus pour l’entraînement.
5. Pouvoir communiquer l’adresse postale sur demande et à la CNIL.
