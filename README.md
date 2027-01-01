# Animation du réseau — DAR AL AMANE

Application mobile (PWA) de suivi de l'animation du réseau automobile de DAR AL AMANE.
Le commercial consigne chaque passage en showroom en moins de deux minutes, en déroulant
le protocole en cinq gestes, y compris sans réseau.

**Lot 1 — Le protocole** : authentification, référentiel en cache, écran de visite,
clôture, stockage hors ligne et synchronisation, fiche showroom en lecture.
**Lot 2 — Le pilotage** : tableau de bord direction (onglet Pilotage, rôles `manager` et `direction`),
couverture par ville et par groupe, alertes 30 jours (RM-07) et passage annoncé échu (RM-08), export CSV mensuel.
**Lot 3 — Les outils** : onglet Outils (simulateur Mourabaha, fiche argumentaire en PDF, PLV avec QR code),
simulateur public `/simulateur` ouvert par le QR code, rapport mensuel automatique (pg_cron, 1er du mois à 6 h).

Le brief de développement fait foi pour la logique : [`docs/BRIEF-DEV.md`](docs/BRIEF-DEV.md).

## Démarrer

```bash
npm install
npm run dev        # sans .env : mode démonstration (29 showrooms embarqués, rien n'est envoyé)
npm test           # règles de clôture, présence, couverture, file hors ligne
npm run build
```

`npm run dev` tourne en mode démonstration ; pour le brancher au vrai projet, copier `.env.example` en `.env.local`.
Le build de production (`npm run build`, Vercel) lit `.env.production` et se connecte au projet Supabase.

## Supabase

1. Projet : `daa-animation-reseau` (ref `hczyognquxalajxbjwtz`, organisation gratuite « DAA Animation réseau », eu-north-1).
   Créé sans droits API automatiques et avec RLS automatique : les droits sont accordés par la migration `droits_api`.
   Migrations et référentiel déjà appliqués le 7 déc. 2026 ; `supabase link --project-ref hczyognquxalajxbjwtz` pour la suite.
2. `supabase db push` applique les nouvelles migrations de `supabase/migrations/`.
3. Authentification : désactiver l'inscription publique et la confirmation d'e-mail.
4. Comptes terrain : trois par agence. Connexion = agence choisie dans la liste (`src/domain/agences.ts`)
   + matricule à 4 chiffres ; l'app essaie les comptes 1 à 3 de l'agence (le matricule désigne le bon).
   Le matricule doit donc rester unique (contrainte `profils.matricule`). Création : `select admin.creer_compte('maarif', 2, '1234');` dans l'éditeur SQL.
   La liste des 54 comptes du 7 déc. 2026 n'est PAS dans le dépôt (fichier privé du projet).
   Ancienne méthode (mot de passe ≥ 6 caractères) : `node scripts/creer-compte.mjs "<agence>" <matricule> "<nom>" <rôle>`
   (clé `service_role`, depuis un poste d'administration uniquement).
5. `npm run types:supabase` régénère les types.

Tests SQL sans Supabase (Postgres 15+ local) :

```bash
psql -d test -f supabase/tests/00_shim_supabase.sql -f supabase/migrations/20261207224339_lot1_protocole.sql \
  -f supabase/migrations/20261207224345_droits_api.sql \
  -f supabase/migrations/20261207224435_durcissement.sql \
  -f supabase/migrations/20261207225150_villes.sql -f supabase/migrations/20261207225201_agences_comptes.sql \
  -f supabase/migrations/20261208000000_lot2_pilotage.sql \
  -f supabase/seed.sql -f supabase/tests/lot1_regles.sql -f supabase/tests/lot2_pilotage.sql
```

## Pilotage (lot 2)

- RPC `pilotage(p_jours)` : un appel rend tout le tableau de bord (30, 90 jours ou `null` = depuis le lancement).
  Formules du brief §7, fuseau Africa/Casablanca, bornes incluses. Couverture : vue matérialisée `kpi.kpi_couverture`
  (schéma `kpi` non exposé à l'API), dénominateur = showrooms **actifs** du périmètre.
- Recalcul (vue + alertes) toutes les heures par pg_cron et à la fin de chaque transaction qui enregistre une visite.
- RPC `export_visites(debut, fin)` : une ligne par visite ; le CSV (UTF-8 avec BOM, `;`) est assemblé dans l'application.
- Comptes de pilotage : « Direction Animation Auto » dans la liste (groupe Siège) + matricule.
  Création : `select admin.creer_compte_pilotage(1, '<matricule>', '<nom>', 'direction');` (→ `direction-1@…`).
- Hors connexion, le dernier tableau reçu reste affiché avec sa date.
- Tests SQL : ajouter `-f supabase/migrations/20261208000000_lot2_pilotage.sql` et `-f supabase/tests/lot2_pilotage.sql`
  à la commande ci-dessus (recette : couverture calculée = calcul manuel).

## Outils (lot 3)

- Simulateur : formule du brief §8.5 dans `src/domain/simulateur.ts`, dix cas de contrôle dans
  `src/domain/simulateur.cas.ts` et [`docs/recette-simulateur.md`](docs/recette-simulateur.md).
  S'ouvre aussi depuis le geste 3 du protocole sans perdre la visite.
- Fiche argumentaire (A4) et PLV (A5) dessinées sur canvas en Open Sans, exportées en PDF par
  `src/outils/pdf.ts` ; QR code encodé par `src/outils/qr.ts` (aucune bibliothèque tierce côté client,
  vérifié par décodage avec jsQR dans les tests).
- Le QR code porte `VITE_URL_PUBLIQUE` (défaut : https://daa-animation-reseau.vercel.app) + `/simulateur`,
  page publique sans connexion où le taux n'est pas modifiable.
- Reporting : migration `lot3_outils`. `kpi.generer_rapport(mois)` archive le CSV du mois dans
  `kpi.rapports_mensuels` ; pg_cron le lance le 1er du mois à 6 h (Casablanca). Téléchargement dans
  Pilotage › Rapports mensuels automatiques. Envoi par e-mail : edge function `rapport-mensuel`
  (non déployée, attend un fournisseur d'e-mail). Destinataires : table `destinataires_reporting`
  (`insert into destinataires_reporting (email, nom) values ('…', '…');` dans l'éditeur SQL).
- Tests SQL : ajouter `-f supabase/migrations/20261209000000_lot3_outils.sql` après le lot 2 et
  `-f supabase/tests/lot3_reporting.sql` en dernier.

## Simulateur des vendeurs (`/simu/`)

- Application installable distincte, pour les vendeurs des showrooms : Mourabaha Basique uniquement, sans mot de passe.
  Seuls appels serveur : identité du vendeur et nombre de simulations. Sources dans `simu/`, calcul partagé avec `src/domain/simulateur.ts`.
  `npm run dev:simu` en local ; `npm run build` la construit dans `dist/simu/` après l'application interne.
- Manifeste, icône et cache propres (`vite.simu.config.ts`). La page `/simulateur` des PLV déjà imprimées est inchangée.
- Adresse dédiée recommandée : ajouter un domaine `simulateur-….vercel.app` au projet Vercel ; `vercel.json` redirige
  alors sa racine vers `/simu/`. Sur le domaine de l'application interne, un téléphone Android où celle-ci est déjà
  installée ouvre `/simu/` dedans et ne propose pas l'installation (les deux périmètres se recouvrent).
- Barèmes : `src/domain/simulateur.ts`. Aucune date de validité affichée. Marge DAA : `AFFICHER_MARGE` dans `src/domain/simulateur-vendeur.ts`.
- Envoi au client : term sheet A4 en PDF, dessiné sur le téléphone (`simu/termsheet.ts`, contenu dans `termSheet()`), partagé en pièce jointe.
  Liens et QR codes diffusés : toujours l'adresse publique (`origineDiffusee`), jamais une adresse de déploiement Vercel.
- Affichette A5 et cartes de poche avec QR code : `node scripts/supports-qr.mjs <origine> <dossier>`.

## Vendeurs ambassadeurs

- Principe : l'usage réel du simulateur désigne l'ambassadeur. Seuils au même endroit : `kpi.reglages_ambassadeur()`
  (30 jours, 5 simulations, 3 jours différents, 14 jours après la visite). Statuts : ambassadeur, à encourager, silencieux.
- Identité : QR personnel `/simu/?v=<jeton>` créé par le commercial (geste 3 ou fiche, hors réseau compris), ou formulaire
  à la première ouverture (affichette). Une personne = un téléphone ; plusieurs jetons possibles.
- iPhone : l'application installée ne partage pas la mémoire de Safari. Le manifeste n'y est pas déclaré
  (`vite.simu.config.ts`) pour que l'adresse retenue contienne le jeton ; à défaut, ressaisir le téléphone rattache à la même fiche.
- Une simulation = un client (`suivreClient`, `src/domain/vendeurs.ts`). Les jours de visite du point de vente sont exclus.
  Le prix, l'avance et le profil du client ne quittent jamais le téléphone.
- Migration `vendeurs_ambassadeurs` ; tests `supabase/tests/vendeurs_ambassadeurs.sql` (après `lot1_regles.sql`).
  Sans la migration, `/simu/` fonctionne comme avant, sans identification.

## Contrôle de présence GPS

- RM-05 révisée (8 déc. 2026) : présence confirmée à **100 m** ou moins du point de vente, avec une mesure GPS
  précise à 100 m ou mieux. Résultats : `present`, `hors_perimetre`, `non_verifiable` (précision insuffisante,
  position refusée ou indisponible, point de vente sans coordonnées). `NULL` = contrôle non effectué.
- Bouton « Confirmer ma présence » en tête de visite ; mesure haute précision (meilleure lecture sur 15 s,
  `src/lib/geoloc.ts`), calcul sur le téléphone (`evaluerPresence`, `src/domain/reseau.ts`) : marche en mode avion.
  Le résultat, la distance, la précision et l'heure de la mesure partent avec la visite.
- Repli : un site sans coordonnées ne peut pas être contrôlé ; une mesure précise à 50 m ou mieux y est
  proposée comme position du site (`positions_proposees`). La direction ou un manager la valide dans Pilotage
  (`valider_position`) : elle s'applique alors à toutes les marques du site.
- Pilotage : RPC `pilotage_presence(p_jours)`. Migration `presence_gps` ; tests `supabase/tests/presence_gps.sql`
  (après `lot1_regles.sql`).

## Hors ligne

- L'application entière est mise en cache par le service worker : elle s'ouvre en mode avion.
- Référentiel (showrooms, contacts, derniers passages) en IndexedDB, rafraîchi à chaque synchronisation.
- Une visite clôturée est d'abord écrite sur le téléphone (`pending`), puis envoyée par la RPC
  `enregistrer_visite` au retour du réseau, à l'ouverture et au retour au premier plan.
- La RPC est idempotente (identifiant généré par le téléphone) : un renvoi ne duplique ni n'écrase rien.
- Une visite refusée par le serveur reste sur le téléphone, signalée par un bandeau.
- La visite en cours de saisie survit à la fermeture de l'application.

## Règles de gestion (brief §6)

| Réf | Où |
|---|---|
| RM-01, RM-02 | `src/domain/protocole.ts` (`peutCloturer`, `estConforme`) et recalcul serveur dans `enregistrer_visite` |
| RM-03, RM-04 | `gestePeutEtreRealise` + contrôle serveur |
| RM-05 | `src/domain/reseau.ts` (`evaluerPresence`) : seuls `presence_geo` et `distance_m` sont stockés |
| RM-06 | `estCouvert` (jours calendaires, fuseau Africa/Casablanca) |
| RM-07, RM-08 | `kpi.conditions_alertes()` / `kpi.actualiser_alertes()` (migration lot 2), recalcul horaire (pg_cron) et après chaque visite ; miroir `src/domain/pilotage.ts` |
| RM-09 | index `contacts_nom_normalise` + fusion dans la RPC et en local |
| RM-10 | triggers `*_immuables`, aucune politique update/delete |
| RM-11 | RLS `visites_*` ; `derniers_passages()` n'expose que la date, sans auteur ; RPC `pilotage` et `export_visites` refusées hors manager/direction, onglet masqué |
| RM-12 | confirmation à la clôture dans `Protocole.tsx` |

## Déploiement

Vercel : importer le dépôt (framework Vite détecté, `npm run build`, sortie `dist`). Aucune variable
à saisir : `.env.production` fournit l'URL Supabase et la clé publishable. Chaque branche poussée
obtient une URL de prévisualisation ; la production suit `main`. Les URL de prévisualisation sont
protégées par la connexion Vercel par défaut (Settings > Deployment Protection) : à désactiver pour
un test sur le téléphone d'un commercial.

## Cockpit Direction

- Le rôle `direction` ouvre un cockpit à quatre onglets (Synthèse, Couverture, Vendeurs, Équipe) à la place de
  Visite / Réseau / Pilotage / Outils ; terrain et managers sont inchangés. Code : `src/ecrans/cockpit/`.
- Données : RPC `pilotage` + `pilotage_presence` + `cockpit` (migration `cockpit_direction`, lecture seule) :
  comparaison avec la période précédente, 12 semaines, qualité des gestes, activité par commercial et agence,
  financeurs, derniers verbatims. Sans la RPC `cockpit`, l'écran s'affiche avec les seuls indicateurs du lot 2.
- Objectifs affichés : brief §2 (couverture 50 %, saisie < 120 s, ≥ 2 contacts par PDV animé, ≥ 40 verbatims/mois).
- Tests : `src/domain/cockpit.test.ts` ; SQL : ajouter la migration après `presence_gps`.
