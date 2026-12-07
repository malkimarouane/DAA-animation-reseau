-- ═════════════════════════════════════════════════════════════════════
-- Lot 1 — Le protocole
-- Référentiel, profils, visites et gestes, verbatims, RLS, RPC de
-- synchronisation idempotente. Brief de développement §5 et §6.
-- Une migration par lot : ne jamais modifier ce fichier une fois livré.
-- ═════════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto;

-- ─────────────────────────────────────────────────────────────
-- TYPES
-- ─────────────────────────────────────────────────────────────
create type ville_t     as enum ('Casablanca','Rabat','Tanger','Autre');
create type financeur_t as enum ('DAA','Captive','Concurrent','Aucun');
create type role_t      as enum ('commercial','animateur','manager','direction');

-- ─────────────────────────────────────────────────────────────
-- PROFILS — rattache un compte Auth à son agence, son matricule et son rôle
-- Connexion : Identifiant = agence, Mot de passe = matricule (CCP ou Animateur)
-- ─────────────────────────────────────────────────────────────
create table profils (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  nom         text not null,
  agence      text not null,
  matricule   text not null unique,
  role        role_t not null default 'commercial',
  actif       boolean not null default true,
  created_at  timestamptz not null default now()
);

-- Évite la récursion RLS : lecture du rôle courant hors politique
create or replace function public.role_courant()
returns role_t
language sql stable security definer set search_path = public
as $$ select role from profils where user_id = auth.uid() and actif $$;

-- ─────────────────────────────────────────────────────────────
-- RÉFÉRENTIEL
-- ─────────────────────────────────────────────────────────────
create table groupes (
  id          uuid primary key default gen_random_uuid(),
  nom         text not null unique,
  convention  boolean not null default false,
  commission_groupe_pct numeric(4,2),
  created_at  timestamptz not null default now()
);

create table showrooms (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique,
  marque        text not null,
  zone          text not null,
  ville         ville_t not null,
  groupe_id     uuid references groupes(id),
  adresse       text,
  lat           numeric(9,6),
  lng           numeric(9,6),
  anime         boolean not null default false,
  financeur     financeur_t not null default 'Aucun',
  animateur_id  uuid references auth.users(id),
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
  fonction     text not null,
  telephone    text,
  email        text,
  actif        boolean not null default true,
  created_at   timestamptz not null default now(),
  unique (showroom_id, nom)
);
-- RM-09 : « Yassine Berrada » et « yassine  berrada » sont le même contact
create unique index contacts_nom_normalise
  on contacts (showroom_id, lower(regexp_replace(trim(nom), '\s+', ' ', 'g')));

-- ─────────────────────────────────────────────────────────────
-- VISITES
-- L'identifiant est généré par le téléphone au démarrage de la visite :
-- c'est la clé d'idempotence de la synchronisation hors ligne.
-- ─────────────────────────────────────────────────────────────
create table visites (
  id              uuid primary key,
  showroom_id     uuid not null references showrooms(id),
  user_id         uuid not null references auth.users(id) default auth.uid(),
  debut_at        timestamptz not null,
  fin_at          timestamptz not null,
  duree_s         int generated always as
                    (extract(epoch from (fin_at - debut_at))::int) stored,
  motif           text not null default 'signature'
                    check (motif in ('signature','animation','evenement')),
  conforme        boolean not null,                       -- RM-02
  presence_geo    boolean not null default false,         -- RM-05
  distance_m      int check (distance_m is null or distance_m >= 0),
  sync_status     text not null default 'synced',
  created_at      timestamptz not null default now(),
  check (fin_at >= debut_at)
);
create index on visites (showroom_id, debut_at desc);
create index on visites (user_id, debut_at desc);

create table visite_gestes (
  visite_id   uuid not null references visites(id) on delete cascade,
  geste       int not null check (geste between 1 and 5),
  realise     boolean not null,
  motif_echec text,
  payload     jsonb not null default '{}',
  primary key (visite_id, geste),
  constraint motif_si_echec check (realise or motif_echec is not null)
);

create table verbatims (
  id           uuid primary key default gen_random_uuid(),
  visite_id    uuid not null references visites(id) on delete cascade,
  showroom_id  uuid not null references showrooms(id),
  contenu      text not null,
  attentes     text[] not null default '{}',
  created_at   timestamptz not null default now()
);
create index on verbatims using gin (attentes);

-- Créée dès le lot 1 pour figer le modèle ; alimentée au lot 2 (RM-07, RM-08)
create table alertes (
  id           uuid primary key default gen_random_uuid(),
  showroom_id  uuid not null references showrooms(id),
  type         text not null check (type in ('sans_passage_30j','rdv_echu')),
  niveau       text not null default 'warning',
  ouverte      boolean not null default true,
  created_at   timestamptz not null default now(),
  resolue_at   timestamptz
);

-- RM-10 : une visite clôturée est immuable, y compris pour le service
create or replace function public.interdire_modification()
returns trigger language plpgsql as $$
begin
  raise exception 'RM-10 : une visite clôturée est immuable. Consigner une nouvelle visite.';
end $$;

create trigger visites_immuables
  before update on visites for each row execute function interdire_modification();
create trigger gestes_immuables
  before update on visite_gestes for each row execute function interdire_modification();
create trigger verbatims_immuables
  before update on verbatims for each row execute function interdire_modification();

-- ─────────────────────────────────────────────────────────────
-- ROW LEVEL SECURITY
-- ─────────────────────────────────────────────────────────────
alter table profils        enable row level security;
alter table groupes        enable row level security;
alter table showrooms      enable row level security;
alter table contacts       enable row level security;
alter table visites        enable row level security;
alter table visite_gestes  enable row level security;
alter table verbatims      enable row level security;
alter table alertes        enable row level security;

create policy profils_soi on profils
  for select using (user_id = auth.uid() or role_courant() in ('manager','direction'));

-- Référentiel : lecture pour tout compte authentifié,
-- écriture pour animateur, manager et direction (§5)
create policy groupes_lecture on groupes for select to authenticated using (true);
create policy groupes_ecriture on groupes for all to authenticated
  using (role_courant() in ('animateur','manager','direction'))
  with check (role_courant() in ('animateur','manager','direction'));

create policy showrooms_lecture on showrooms for select to authenticated using (true);
create policy showrooms_ecriture on showrooms for all to authenticated
  using (role_courant() in ('animateur','manager','direction'))
  with check (role_courant() in ('animateur','manager','direction'));

create policy contacts_lecture on contacts for select to authenticated using (true);
create policy contacts_ecriture on contacts for all to authenticated
  using (role_courant() in ('animateur','manager','direction'))
  with check (role_courant() in ('animateur','manager','direction'));
-- Les commerciaux alimentent le CRM via enregistrer_visite() (RM-09)

-- RM-11 : un commercial voit et écrit ses propres visites
create policy visites_lecture_soi on visites
  for select using (user_id = auth.uid());
create policy visites_insertion_soi on visites
  for insert with check (user_id = auth.uid());
-- RM-11 : manager et direction lisent tout
create policy visites_lecture_pilotage on visites
  for select using (role_courant() in ('manager','direction'));
-- RM-10 : aucune politique update ni delete → refusé

create policy gestes_lecture on visite_gestes for select using (
  exists (select 1 from visites v where v.id = visite_id
          and (v.user_id = auth.uid() or role_courant() in ('manager','direction'))));
create policy gestes_insertion on visite_gestes for insert with check (
  exists (select 1 from visites v where v.id = visite_id and v.user_id = auth.uid()));

create policy verbatims_lecture on verbatims for select using (
  exists (select 1 from visites v where v.id = visite_id
          and (v.user_id = auth.uid() or role_courant() in ('manager','direction'))));
create policy verbatims_insertion on verbatims for insert with check (
  exists (select 1 from visites v where v.id = visite_id and v.user_id = auth.uid()));

create policy alertes_lecture on alertes for select to authenticated using (true);

-- ─────────────────────────────────────────────────────────────
-- DERNIER PASSAGE PAR SHOWROOM
-- Le commercial ne voit que ses visites (RM-11) mais doit savoir quels
-- sites sont en retard (§8.1). On n'expose que la date, sans auteur.
-- ─────────────────────────────────────────────────────────────
create or replace function public.derniers_passages()
returns table (showroom_id uuid, derniere_visite timestamptz)
language sql stable security definer set search_path = public
as $$
  select v.showroom_id, max(v.debut_at)
  from visites v
  where auth.uid() is not null
  group by v.showroom_id
$$;
revoke all on function public.derniers_passages() from public, anon;
grant execute on function public.derniers_passages() to authenticated;

-- ─────────────────────────────────────────────────────────────
-- ENREGISTRER UNE VISITE — point d'entrée unique de la synchronisation
-- Atomique : visite + 5 gestes + verbatim + fusion des contacts.
-- Idempotent : un renvoi du même identifiant ne crée ni n'écrase rien
-- (§4.5 : une visite n'est jamais écrasée).
-- ─────────────────────────────────────────────────────────────
create or replace function public.enregistrer_visite(p jsonb)
returns jsonb
language plpgsql security invoker set search_path = public
as $$
declare
  v_id        uuid := (p->>'id')::uuid;
  v_showroom  uuid := (p->>'showroom_id')::uuid;
  v_gestes    jsonb := p->'gestes';
  v_conforme  boolean;
  v_nb        int;
  g           jsonb;
  c           jsonb;
  v_verbatim  uuid;
  v_nom       text;
begin
  if auth.uid() is null then
    raise exception 'Session expirée' using errcode = '28000';
  end if;

  -- idempotence : déjà reçue → on rend la main sans rien toucher
  if exists (select 1 from visites where id = v_id) then
    return jsonb_build_object('id', v_id, 'statut', 'deja_recue');
  end if;

  -- RM-01 : les cinq gestes doivent être traités, chacun une fois
  select count(distinct (x->>'geste')::int) into v_nb
  from jsonb_array_elements(v_gestes) x
  where (x->>'geste')::int between 1 and 5;
  if v_nb <> 5 or jsonb_array_length(v_gestes) <> 5 then
    raise exception 'RM-01 : les cinq gestes doivent être traités avant clôture';
  end if;

  -- RM-02 : conforme si et seulement si les cinq gestes sont réalisés (recalculé serveur)
  select bool_and((x->>'realise')::boolean) into v_conforme
  from jsonb_array_elements(v_gestes) x;

  -- RM-03 : geste 1 réalisé ⇒ au moins un contact nominatif
  if exists (select 1 from jsonb_array_elements(v_gestes) x
             where (x->>'geste')::int = 1 and (x->>'realise')::boolean
               and coalesce(jsonb_array_length(x->'payload'->'contacts'), 0) < 1) then
    raise exception 'RM-03 : le geste 1 exige au moins un contact nominatif';
  end if;

  -- RM-04 : geste 3 réalisé ⇒ au moins une démonstration et le modèle utilisé
  if exists (select 1 from jsonb_array_elements(v_gestes) x
             where (x->>'geste')::int = 3 and (x->>'realise')::boolean
               and (coalesce((x->'payload'->>'demos')::int, 0) < 1
                    or coalesce(trim(x->'payload'->>'modele'), '') = '')) then
    raise exception 'RM-04 : le geste 3 exige une démonstration et le modèle du véhicule';
  end if;

  insert into visites (id, showroom_id, user_id, debut_at, fin_at, motif,
                       conforme, presence_geo, distance_m, sync_status)
  values (v_id, v_showroom, auth.uid(),
          (p->>'debut_at')::timestamptz, (p->>'fin_at')::timestamptz,
          coalesce(p->>'motif', 'signature'),
          v_conforme,
          coalesce((p->>'presence_geo')::boolean, false),   -- RM-05 : jamais de coordonnées
          (p->>'distance_m')::int,
          'synced');

  for g in select * from jsonb_array_elements(v_gestes) loop
    -- geste 4 : le verbatim devient un enregistrement à part entière
    if (g->>'geste')::int = 4 and (g->>'realise')::boolean then
      insert into verbatims (visite_id, showroom_id, contenu, attentes, created_at)
      values (v_id, v_showroom, trim(g->'payload'->>'contenu'),
              coalesce(array(select jsonb_array_elements_text(g->'payload'->'attentes')), '{}'),
              (p->>'fin_at')::timestamptz)
      returning id into v_verbatim;
      g := jsonb_set(g, '{payload}', jsonb_build_object('verbatim_id', v_verbatim));
    end if;

    insert into visite_gestes (visite_id, geste, realise, motif_echec, payload)
    values (v_id, (g->>'geste')::int, (g->>'realise')::boolean,
            nullif(g->>'motif_echec', ''), coalesce(g->'payload', '{}'::jsonb));

    -- RM-09 : les contacts du geste 1 alimentent le CRM, fusionnés jamais dupliqués
    if (g->>'geste')::int = 1 and (g->>'realise')::boolean then
      for c in select * from jsonb_array_elements(g->'payload'->'contacts') loop
        v_nom := regexp_replace(trim(c->>'nom'), '\s+', ' ', 'g');
        if v_nom <> '' and not exists (
          select 1 from contacts
          where showroom_id = v_showroom
            and lower(regexp_replace(trim(nom), '\s+', ' ', 'g')) = lower(v_nom)) then
          insert into contacts (showroom_id, nom, fonction)
          values (v_showroom, v_nom, coalesce(nullif(c->>'fonction', ''), 'Conseiller commercial'))
          on conflict do nothing;
        end if;
      end loop;
    end if;
  end loop;

  return jsonb_build_object('id', v_id, 'statut', 'enregistree', 'conforme', v_conforme);
end $$;

-- RM-09 : tout compte de terrain peut ajouter un contact au CRM (geste 1).
-- Le doublon est empêché par l'index normalisé contacts_nom_normalise ;
-- la modification et la suppression restent réservées (contacts_ecriture).
create policy contacts_ajout_terrain on contacts for insert to authenticated
  with check (true);

revoke all on function public.enregistrer_visite(jsonb) from public, anon;
grant execute on function public.enregistrer_visite(jsonb) to authenticated;
