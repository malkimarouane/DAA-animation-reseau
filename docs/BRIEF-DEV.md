# Brief de développement — Animation du réseau automobile

**DAR AL AMANE · Saham Bank** — Direction Animation Auto
Document de cadrage destiné à l'agent de développement. Version 1.2 — décembre 2026 (§14 : charte DAR AL AMANE v2.0).

---

## 0. Comment utiliser ce document

Ce brief est auto-portant : il contient le contexte métier, le modèle de données, les règles
de gestion numérotées, les formules d'indicateurs et les critères de recette. Le prototype
cliquable fourni à côté (`prototype-animation-reseau.html`) fait foi pour l'ergonomie et les
libellés ; ce document fait foi pour la logique.

En cas de contradiction entre les deux, **ce document l'emporte**, sauf sur les textes affichés
à l'écran, où le prototype l'emporte.

---

## 1. Contexte métier — pourquoi cette application existe

La Mourabaha impose à la banque d'acquérir le véhicule avant de le revendre. Un commercial DAA
se déplace donc en concession pour **chaque dossier**, afin de signer le contrat d'achat puis le
contrat de Mourabaha. Le déplacement est constitutif du produit : il est déjà payé.

Mais la visite est transactionnelle. Le commercial entre, fait signer, repart. Son interlocuteur
est l'administration des ventes, jamais le plateau de vente. Le conseiller assis à trois mètres
n'est ni salué, ni informé, ni équipé.

L'étude terrain menée sur 85 showrooms établit le coût de cette omission :

| Constat | Valeur |
|---|---|
| Notoriété spontanée DAA en showroom **animé** | 100 % |
| Notoriété spontanée DAA en showroom **non animé** | 16 % |
| Multiplicateur de l'animation sur la notoriété | **× 6,1** |
| Multiplicateur sur la première citation | × 7,2 |
| Couverture animation actuelle du réseau | 33 % |

Aucune autre variable — ville, marque, segment, présence d'un concurrent — ne produit un écart
de cette ampleur.

**L'application a un seul objet :** transformer la visite de signature en visite d'animation,
en rendant le protocole en cinq gestes exécutable en moins de deux minutes de saisie, opposable,
et mesurable par le comité de direction.

> Ce n'est pas un CRM. C'est un outil de discipline opérationnelle qui produit, en effet de bord,
> un CRM et une base terrain.

---

## 2. Définition du succès

Le produit est réussi si, trois mois après déploiement :

| Critère | Cible |
|---|---|
| Temps médian de saisie d'une visite | < 120 s |
| Part des visites de signature donnant lieu à une visite consignée | > 80 % |
| Couverture à 30 jours du réseau | 33 % → 50 % |
| Contacts nominatifs enregistrés par point de vente animé | ≥ 2 |
| Verbatims collectés par mois | ≥ 40 |

Si la saisie dépasse deux minutes, le produit échoue, quelle que soit la qualité du reste.
**Chaque arbitrage d'ergonomie se tranche par ce critère.**

---

## 3. Stack

Alignée sur la chaîne déjà en production chez l'utilisateur (PowerJE) pour éviter un second
écosystème à maintenir.

```
Front    React 18 + Vite + TypeScript
Style    CSS modules ou Tailwind — pas de librairie de composants lourde
Back     Supabase (Postgres 15, Auth, Row Level Security, Storage)
Déploy   Vercel (préproduction sur branche, production sur main)
PWA      vite-plugin-pwa — installable, offline-first obligatoire
Charts   Recharts, ou SVG natif pour les barres de couverture (préféré : plus léger)
```

**Contraintes dures**

- Mobile-first strict. Le poste de travail du commercial est un téléphone, debout, dans un showroom.
- Fonctionne hors connexion : les sous-sols de concession n'ont pas de réseau.
- Aucune dépendance tierce non auditée côté client : c'est un outil bancaire.
- Pas d'authentification lourde à l'ouverture : session persistante 30 jours.

---

## 4. Architecture

```
┌─────────────────────────────────────────────┐
│  PWA React (mobile)                         │
│  ├── IndexedDB : file d'attente des visites │
│  ├── Cache du référentiel showrooms         │
│  └── Sync au retour du réseau               │
└──────────────────┬──────────────────────────┘
                   │ supabase-js
┌──────────────────┴──────────────────────────┐
│  Supabase                                    │
│  ├── Postgres + RLS par rôle                 │
│  ├── Vues matérialisées : KPI                │
│  ├── Edge function : export mensuel CSV      │
│  └── pg_cron : détection des sites en retard │
└─────────────────────────────────────────────┘
```

**Offline-first — comportement attendu**

1. Au premier lancement authentifié, le référentiel complet (showrooms + contacts) est mis en cache.
2. Une visite clôturée hors ligne est écrite en IndexedDB avec `sync_status = 'pending'`.
3. La synchronisation se déclenche au retour du réseau et à chaque ouverture de l'application.
4. L'écran d'accueil affiche un bandeau discret tant que des visites sont en attente.
5. En cas de conflit, le serveur conserve les deux enregistrements : une visite n'est jamais écrasée.

---

## 5. Modèle de données

```sql
-- ─────────────────────────────────────────────────────────────
-- RÉFÉRENTIEL
-- ─────────────────────────────────────────────────────────────

create type ville_t     as enum ('Casablanca','Rabat','Tanger','Autre');
create type financeur_t as enum ('DAA','Captive','Concurrent','Aucun');
create type role_t      as enum ('commercial','animateur','manager','direction');

create table groupes (
  id          uuid primary key default gen_random_uuid(),
  nom         text not null unique,              -- Bugshan, Jameel Company, M Automotive…
  convention  boolean not null default false,    -- convention-cadre signée
  commission_groupe_pct numeric(4,2),            -- ex. 1.50
  created_at  timestamptz not null default now()
);

create table showrooms (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique,            -- C01, R01, T01
  marque        text not null,
  zone          text not null,                   -- Aïn Sebaâ, Avenue Hassan II…
  ville         ville_t not null,
  groupe_id     uuid references groupes(id),
  adresse       text,
  lat           numeric(9,6),
  lng           numeric(9,6),
  anime         boolean not null default false,  -- statut issu de l'étude terrain
  financeur     financeur_t not null default 'Aucun',
  animateur_id  uuid references auth.users(id),  -- affectation nominative
  frequence_cible_jours int not null default 30,
  actif         boolean not null default true,
  created_at    timestamptz not null default now()
);
create index on showrooms (ville, groupe_id);
create index on showrooms (animateur_id);

create table contacts (
  id           uuid primary key default gen_random_uuid(),
  showroom_id  uuid not null references showrooms(id) on delete cascade,
  nom          text not null,
  fonction     text not null,                    -- Conseiller commercial, Chef des ventes…
  telephone    text,
  email        text,
  actif        boolean not null default true,
  created_at   timestamptz not null default now(),
  unique (showroom_id, nom)
);

-- ─────────────────────────────────────────────────────────────
-- VISITES
-- ─────────────────────────────────────────────────────────────

create table visites (
  id              uuid primary key default gen_random_uuid(),
  showroom_id     uuid not null references showrooms(id),
  user_id         uuid not null references auth.users(id),
  debut_at        timestamptz not null,
  fin_at          timestamptz not null,
  duree_s         int generated always as
                    (extract(epoch from (fin_at - debut_at))::int) stored,
  motif           text not null default 'signature',  -- signature | animation | evenement
  conforme        boolean not null,                   -- RM-02
  presence_geo    boolean not null default false,     -- RM-05
  distance_m      int,
  sync_status     text not null default 'synced',
  created_at      timestamptz not null default now()
);
create index on visites (showroom_id, debut_at desc);
create index on visites (user_id, debut_at desc);

-- un enregistrement par geste : c'est la preuve d'exécution
create table visite_gestes (
  visite_id   uuid not null references visites(id) on delete cascade,
  geste       int not null check (geste between 1 and 5),
  realise     boolean not null,
  motif_echec text,                                   -- obligatoire si realise = false
  payload     jsonb not null default '{}',            -- cf. schémas ci-dessous
  primary key (visite_id, geste),
  constraint motif_si_echec check (realise or motif_echec is not null)
);

create table verbatims (
  id           uuid primary key default gen_random_uuid(),
  visite_id    uuid not null references visites(id) on delete cascade,
  showroom_id  uuid not null references showrooms(id),
  contenu      text not null,
  attentes     text[] not null default '{}',          -- Animation, Simulateur, Délais…
  created_at   timestamptz not null default now()
);
create index on verbatims using gin (attentes);

create table alertes (
  id           uuid primary key default gen_random_uuid(),
  showroom_id  uuid not null references showrooms(id),
  type         text not null,                         -- sans_passage_30j | rdv_echu
  niveau       text not null default 'warning',
  ouverte      boolean not null default true,
  created_at   timestamptz not null default now(),
  resolue_at   timestamptz
);
```

**Schémas `payload` par geste**

| Geste | Clé | Contenu |
|---|---|---|
| 1 — Se présenter | `contacts` | `[{contact_id?, nom, fonction}]` — min. 1, cible 2 |
| 2 — Laisser une trace | `supports` | `{carte:bool, fiche:bool, plv:bool}` — min. 1 à vrai |
| 3 — Démonstration | `demos`, `modele` | `{demos:int ≥ 1, modele:string}` |
| 4 — Recueillir | `verbatim_id` | référence vers `verbatims` |
| 5 — Passage suivant | `dans_jours`, `date_cible` | `{dans_jours:14\|30\|45, date_cible:date}` |

**Row Level Security**

```sql
alter table visites enable row level security;

-- un commercial voit et écrit ses propres visites
create policy visites_self on visites
  for all using (user_id = auth.uid());

-- manager et direction lisent tout
create policy visites_lecture_pilotage on visites
  for select using (
    exists (select 1 from profils p
            where p.user_id = auth.uid() and p.role in ('manager','direction'))
  );

-- une visite est immuable une fois clôturée (traçabilité)
create policy visites_pas_de_modif on visites
  for update using (false);
```

Le référentiel `showrooms` et `contacts` est en lecture pour tous les rôles authentifiés,
en écriture pour `animateur`, `manager`, `direction`.

---

## 6. Règles métier

| Réf | Règle |
|---|---|
| **RM-01** | Une visite ne peut être clôturée que si les **cinq** gestes ont été traités — soit réalisés, soit déclarés non réalisables avec motif. Aucun geste ne peut rester vide. |
| **RM-02** | Une visite est **conforme** si et seulement si les cinq gestes sont réalisés. Sinon elle est **partielle** : elle compte dans les passages et dans la couverture, pas dans les visites conformes. |
| **RM-03** | Le geste 1 exige au moins un contact nominatif. L'objectif affiché est deux ; un seul n'empêche pas la validation mais l'interface le signale. |
| **RM-04** | Le geste 3 exige au moins une démonstration et le modèle du véhicule utilisé. La simulation se fait sur un véhicule du showroom, jamais sur un exemple générique. |
| **RM-05** | *(Révisée le 8 déc. 2026 : 100 m, voir README.)* La géolocalisation est **facultative**. Elle confirme la présence si la distance au point de vente est inférieure à **3 000 m**. Les coordonnées brutes ne sont jamais stockées : seuls `presence_geo` et `distance_m` le sont. |
| **RM-06** | Un showroom est **couvert** si son dernier passage, conforme ou partiel, date de 30 jours ou moins. |
| **RM-07** | Une alerte `sans_passage_30j` est ouverte dès qu'un showroom actif dépasse 30 jours sans passage. Elle se referme automatiquement à la visite suivante. |
| **RM-08** | Une alerte `rdv_echu` est ouverte quand la date annoncée au geste 5 est dépassée de plus de 7 jours sans nouveau passage. |
| **RM-09** | Les contacts saisis au geste 1 alimentent le CRM du showroom. Un doublon de nom sur un même showroom est fusionné, jamais dupliqué. |
| **RM-10** | Une visite clôturée est **immuable**. Une correction se fait par une nouvelle visite, pas par modification. |
| **RM-11** | Un commercial ne voit que ses visites. Le pilotage agrégé est réservé aux rôles `manager` et `direction`. |
| **RM-12** | Deux visites sur le même showroom le même jour par le même utilisateur déclenchent une confirmation avant enregistrement. |

---

## 7. Indicateurs — formules exactes

Toutes les périodes sont glissantes, bornes incluses, sur le fuseau `Africa/Casablanca`.

```
visites_conformes(P)   = count(visites where conforme and debut_at ∈ P)
visites_totales(P)     = count(visites where debut_at ∈ P)
taux_conformite(P)     = visites_conformes(P) / visites_totales(P)

derniere_visite(S)     = max(debut_at) des visites du showroom S
couvert(S)             = (today − derniere_visite(S)) ≤ 30 jours
taux_couverture(F)     = count(S ∈ F where couvert(S)) / count(S ∈ F where actif)
                         F = filtre : réseau entier, ville, groupe, animateur

demonstrations(P)      = Σ payload->>'demos' des gestes 3 réalisés sur P
verbatims(P)           = count(verbatims where created_at ∈ P)
part_affichage(F)      = count(S ∈ F avec PLV déposée dans les 90 j) / count(S ∈ F)
frequence_moy(S)       = moyenne des écarts entre passages consécutifs sur 180 j
```

Le dénominateur du taux de couverture est **le nombre de showrooms actifs du périmètre**,
jamais le nombre de showrooms visités. C'est l'erreur à ne pas commettre : elle produirait
mécaniquement 100 %.

Implémenter en vue matérialisée rafraîchie toutes les heures :

```sql
create materialized view kpi_couverture as
select s.ville, g.nom as groupe, s.animateur_id,
       count(*) filter (where s.actif) as sites,
       count(*) filter (where s.actif and v.derniere >= current_date - 30) as couverts
from showrooms s
left join groupes g on g.id = s.groupe_id
left join lateral (
  select max(debut_at)::date as derniere from visites where showroom_id = s.id
) v on true
group by 1,2,3;
```

---

## 8. Écrans

Quatre onglets. Le prototype fait foi pour les libellés exacts.

### 8.1 Visite (onglet par défaut)

L'écran d'ouverture **n'est pas un tableau de bord**. C'est la liste des points de vente en
retard de passage, triée par ancienneté, pour que le commercial parte de là. Un champ de
recherche permet d'atteindre n'importe quel site.

### 8.2 Protocole — l'écran central

Colonne verticale à cinq nœuds qui se remplit à mesure, chronomètre en tête. Un seul geste
ouvert à la fois ; la validation ouvre automatiquement le suivant non traité.

Chaque panneau ne demande que ce que le geste doit prouver — rien d'autre. Le lien
« Non réalisable » enregistre un motif prédéfini et fait passer au geste suivant.

Le bouton de clôture reste désactivé tant que les cinq gestes ne sont pas traités, et son
libellé indique combien il en reste.

### 8.3 Réseau — le CRM

Filtres ville et statut (`Tous`, `À relancer`, `Suivis`, `Sans financeur`). La fiche showroom
cumule : statut d'animation, financeur installé, ancienneté du dernier passage, contacts,
historique des visites, verbatims horodatés.

### 8.4 Pilotage

Réservé aux rôles `manager` et `direction` (RM-11). Sélecteur de période, quatre indicateurs
clés, couverture par ville et par groupe en barres, attentes les plus citées, liste des alertes,
export CSV.

### 8.5 Outils

Simulateur Mourabaha, fiche argumentaire téléchargeable, PLV numérique. Ces trois outils
conditionnent l'exécution des gestes 2 et 3 : ce sont les deux demandes les plus fréquentes
du réseau. **Sans eux, le protocole n'est pas exécutable.**

**Simulateur — formule**

```
capital    = prix − apport
i          = taux_annuel / 12 / 100
mensualité = capital × i / (1 − (1 + i)^(−durée))        [i > 0]
mensualité = capital / durée                              [Mourabaha Easy, i = 0]
marge      = mensualité × durée − capital
```

Mention obligatoire sous le résultat : simulation indicative, hors assurance Takaful et frais
de dossier, offre ferme après étude du dossier. **À faire valider par la Conformité avant
mise en production.**

---

## 9. Reporting et alertes

**Export mensuel** — edge function déclenchée par `pg_cron` le 1er de chaque mois à 06:00 :
génère un CSV (une ligne par visite : date, heure, ville, groupe, point de vente, conformité,
durée, contacts, démonstrations, attentes, verbatim) et l'envoie aux destinataires de la table
`destinataires_reporting`. Encodage UTF-8 avec BOM, séparateur `;` — ouverture directe sous
Excel en configuration marocaine.

**Alertes** — `pg_cron` quotidien à 07:00 : ouvre les alertes RM-07 et RM-08, referme celles
dont la condition a disparu, notifie l'animateur affecté.

---

## 10. Conformité et données personnelles

Trois points à faire trancher **avant** la mise en production, pas après :

1. **Géolocalisation des collaborateurs.** Le traitement doit être déclaré et proportionné.
   Le choix retenu — facultatif, pas de stockage des coordonnées, seulement un booléen et une
   distance — vise cette proportionnalité, mais relève de la Direction Conformité et de la
   déclaration CNDP.
2. **Contacts des conseillers de concession.** Ce sont des données personnelles de tiers,
   collectées en contexte professionnel. Information des personnes et durée de conservation
   à cadrer.
3. **Simulateur.** Tout affichage de mensualité engage la banque. Libellés et mentions légales
   à valider par la Conformité, et l'alignement produit par le CSO si le paramétrage de
   Mourabaha Easy est exposé.

---

## 11. Jalons et recette

### Lot 1 — Le protocole (2 à 3 semaines)
Authentification, référentiel showrooms en cache, écran de visite complet, clôture, stockage
offline et synchronisation, fiche showroom en lecture.

*Recette :* une visite complète se consigne en moins de 120 s sur un téléphone, en mode avion,
et remonte intacte au retour du réseau.

### Lot 2 — Le pilotage (2 semaines)
Tableau de bord, couverture par ville et par groupe, alertes 30 jours, export CSV, rôles et RLS.

*Recette :* le taux de couverture calculé par l'application est identique au calcul manuel sur
l'échantillon de référence, à l'unité près.

### Lot 3 — Les outils (2 semaines)
Simulateur, fiche argumentaire, PLV avec QR code, reporting mensuel automatisé.

*Recette :* la mensualité produite par le simulateur est identique à celle du moteur de
tarification de la banque sur dix cas de contrôle.

### Pilote
Deux secteurs : avenue Hassan II à Rabat (19 showrooms, couvrables à pied) et le pôle
Aïn Sebaâ à Casablanca. Quatre semaines, puis mesure du temps de saisie réel et du taux
de consignation avant généralisation.

---

## 12. Hors périmètre v1

À écarter explicitement pour tenir les délais :

- Gestion des dossiers Mourabaha eux-mêmes — l'application ne touche pas au système de gestion.
- Commissionnement des conseillers — dépend d'un arbitrage Direction Financière et CSO non rendu.
- Photos et pièces jointes — alourdissent la saisie et le stockage hors ligne.
- Mode tablette et écran bureau — le pilotage se consulte sur mobile en v1.
- Multilingue — français uniquement.

---

## 13. Données de référence

Le prototype contient 29 showrooms réels de l'échantillon terrain, avec leurs groupes, zones,
statut d'animation et financeur installé. Les reprendre comme seed : ce sont de vraies données,
pas des exemples.

Référentiel complet à importer depuis le classeur Excel codé de l'étude terrain : 85 points de
vente, Casablanca 32 · Rabat 19 · Tanger 13 et secondaires.

Zones et coordonnées de contrôle pour la géolocalisation :

| Zone | Lat | Lng |
|---|---|---|
| Aïn Sebaâ | 33.610 | −7.530 |
| Lalla Yacout | 33.590 | −7.618 |
| Aïn Diab | 33.590 | −7.670 |
| Bouskoura | 33.450 | −7.650 |
| Bahmad | 33.575 | −7.590 |
| Avenue Hassan II | 34.015 | −6.836 |
| Tanger centre | 35.759 | −5.834 |

Ces coordonnées sont des centroïdes de zone, suffisants pour un contrôle à 3 km. Les
coordonnées exactes par point de vente sont à relever lors du pilote.

---

## 14. Identité visuelle

Charte DAR AL AMANE **version 2.0**, adoptée le 8 décembre 2026 (refonte visuelle ; remplace la
version du 7 décembre). Logo officiel inchangé : `charte/logo-dar-al-amane.png`.

```
Rôle                              Couleur    Usage
Orange DAA                        #E97124    Logo, accents, jauges, onglet actif. Jamais en texte sur fond clair.
Orange action (fond de bouton)    #BE5410    Bouton principal, texte blanc (4,7:1).
Orange texte                      #AD4C0E    Texte orange sur ivoire (4,7:1).
Orange pâle                       #FCEBDD    Fond de l'onglet actif, bandeau démonstration.
Vert clair                        #5CA785    Boutons secondaires (contour), pictogrammes, réussite, jauges de couverture.
Vert foncé (texte)                #2F6E52    Texte des boutons secondaires et des liens (6,0:1 sur blanc).
Vert pâle                         #E3F0E9    Fond des choix sélectionnés et des pastilles d'icône.
Ivoire                            #F0EDDE    Fond de page principal.
Sable                             #F5F2EB    Fond de section alterné.
Blanc                             #FFFFFF    Cartes.
Anthracite                        #262A2D    Texte principal (12,3:1 sur ivoire), carte de résultat.
Gris secondaire                   #5E6166    Texte secondaire (5,3:1 sur ivoire).
Trait                             #E2DCC8    Filets et bordures.
Rouge alerte                      #B3261E    Alertes et retards uniquement (5,6:1 sur ivoire).
```

**Contrastes (WCAG 2.1 AA).** Le blanc sur l'orange du logo (3,1:1) et sur le vert clair (2,9:1)
est insuffisant pour du texte courant : les boutons utilisent donc l'orange action #BE5410
(texte blanc) et, pour le secondaire, un contour vert clair avec un texte vert foncé #2F6E52.
L'orange #E97124 reste réservé aux surfaces sans texte courant (logo, jauges, accents).

**Hiérarchie des boutons.**
- Principal (`.bp`) : orange plein, un seul par écran — Se connecter, Geste réalisé, Clôturer la visite, Télécharger.
- Secondaire (`.bs`) : fond blanc, contour vert clair, texte vert foncé — Vérifier ma position, Ouvrir le simulateur, Partager, Exporter.
- Discret (`.bq`) : texte seul — Non réalisable (rouge), Annuler.
- Zones tactiles : 54 px de haut pour les boutons, 42 px pour les puces de choix, 50 px pour les champs.
- Un choix sélectionné (puce) est vert avec une coche, pour ne jamais le confondre avec une action (orange).

**Composition.** Police Open Sans (repli Arial), chiffres tabulaires. Cartes blanches arrondies
(16 px), ombres légères, pictogrammes au trait dans des pastilles vert pâle. Bandeau blanc avec le
logo ; navigation basse blanche, onglet actif orange. Les sections longues alternent ivoire et sable.
L'orange porte l'institution ; le rouge ne sert qu'à l'alerte et au retard.

**Documents imprimables.** Fiche argumentaire (A4) : bandeau ivoire, filet orange, cartes
alternées sable / blanc, pastilles vert clair. PLV (A5) : bandeau orange avec le logo, fond ivoire,
accroche anthracite et orange texte, QR code sur cartouche blanc liseré vert, appel à l'action
sur pastille vert foncé.

Écran de connexion : Identifiant = agence ; Mot de passe = matricule du CCP ou de l'Animateur ;
session conservée 30 jours sur l'appareil.

Nom de l'entité écrit **DAR AL AMANE** en toutes lettres, DAA en abréviation.

---

## 15. Conventions

- Tout le code, les commentaires et les libellés en français.
- Pas de `any` en TypeScript ; les types du modèle sont générés depuis Supabase.
- Une migration SQL par lot, numérotée, jamais de modification rétroactive d'une migration livrée.
- Chaque règle de gestion implémentée porte son référentiel en commentaire : `// RM-06`.
- Tests sur les formules d'indicateurs et sur la logique de clôture — le reste peut attendre.
