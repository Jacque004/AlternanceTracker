# Violation de données et exercice des droits

Document interne. À suivre tel quel. La politique de confidentialité, version `2026-12-11`, indique déjà aux personnes le délai d’un mois et le contact `jacquesloemba@outlook.fr`.

## 1. Violation de données

Une violation est un accès, une perte, une modification ou une divulgation de données personnelles qui ne devait pas avoir lieu. Exemples : clé `service_role` exposée, bucket de photos redevenu public, e-mails partis au mauvais destinataire, export d’un compte consulté par un autre.

Dès la découverte :

1. Noter la date et l’heure de découverte, ce qui est connu, et qui est au courant.
2. Couper l’accès (révoquer la clé, fermer la politique, désactiver la fonction) avant de chercher plus loin.
3. Estimer quelles personnes sont concernées, quelles données, et si le risque est réel pour elles (usurpation, lecture d’un CV, envoi d’un e-mail non voulu).

Notification à la CNIL : si le risque pour les personnes n’est pas improbable, signaler la violation sur [cnil.fr](https://www.cnil.fr) dans les 72 heures après en avoir pris connaissance. Le signalement indique la nature de la violation, les catégories de personnes et de données, le nombre approximatif, les conséquences, les mesures prises, et le contact du responsable.

Information des personnes : si le risque est élevé, écrire aux personnes concernées dans un langage clair, avec la nature de la violation, le contact, les conséquences probables et les mesures pour s’en protéger. Ce message ne part pas si les données étaient illisibles pour un tiers, si les mesures prises ont écarté le risque élevé, ou si informer chacun demanderait un effort disproportionné. Dans ce dernier cas, une communication publique remplace les messages individuels.

Même lorsqu’aucune notification n’est due, conserver une note : faits, effets, décision de notifier ou non, et motif. L’article 33.5 demande cette trace.

## 2. Demandes des personnes

Canal : `jacquesloemba@outlook.fr`. Accuser réception.

Vérifier que le message vient du titulaire du compte (même adresse e-mail, ou réponse depuis le compte). Ne demander une pièce d’identité que si un doute reste. La détruire, ou l’effacer, dès que la vérification est faite.

Répondre dans un délai d’un mois. Si la demande est complexe ou si elles sont nombreuses, prolonger de deux mois au plus, et le dire pendant le premier mois.

| Demande | Réponse |
| --- | --- |
| Accès, portabilité | Indiquer le bouton « Télécharger mes données » dans Mon espace, ou produire le même fichier |
| Rectification | Mon espace et les candidatures, ou correction faite à sa place |
| Effacement | « Supprimer mon compte », ou la fonction `delete-user` si la personne ne peut plus se connecter |
| Opposition aux e-mails | Couper les cases de Mon espace, ou le lien de la relance |
| Limitation | Geler le traitement demandé (par exemple ne plus envoyer d’e-mails, ne plus lancer d’analyse) le temps de la suite, et le confirmer par écrit |
| Adresse du responsable | Envoyer l’adresse postale. Elle n’est pas publiée sur le site |

Refus possible seulement dans les cas prévus par le règlement (demande manifestement infondée ou excessive, ou droit qui ne s’applique pas). Le refus est motivé, et rappelle la réclamation possible auprès de la CNIL.

Les sauvegardes Supabase et les journaux des hébergeurs ne s’effacent pas le jour même. Le dire si la personne demande une disparition immédiate de toute copie. Elles ne servent pas à rouvrir un compte supprimé.
