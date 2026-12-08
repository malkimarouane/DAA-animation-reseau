-- ═════════════════════════════════════════════════════════════════════
-- Lot 2 — Le pilotage
-- Indicateurs (brief §7), couverture par ville et par groupe en vue
-- matérialisée, alertes RM-07 et RM-08, export CSV des visites, compte
-- de pilotage. Une migration par lot : ne jamais modifier ce fichier une
-- fois livré.
--
-- Projet créé SANS droits API automatiques : tout ce qui est exposé ici
-- reçoit ses GRANT explicites en fin de fichier. Le schéma « kpi » n'est
-- pas exposé par l'API : on n'y accède que par les RPC pilotage() et
-- export_visites(), réservées aux rôles manager et direction (RM-11).
-- ═════════════════════════════════════════════════════════════════════

create schema if not exists kpi;
revoke all on schema kpi from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- CALENDRIER — toutes les périodes sur le fuseau Africa/Casablanca (§7)
-- ─────────────────────────────────────────────────────────────
create or replace function kpi.jour(t timestamptz)
returns date language sql stable set search_path = ''
as $$ select (t at time zone 'Africa/Casablanca')::date $$;

create or replace function kpi.aujourdhui()
returns date language sql stable set search_path = ''
as $$ select (now() at time zone 'Africa/Casablanca')::date $$;

-- ─────────────────────────────────────────────────────────────
-- COUVERTURE — vue matérialisée du brief §7, rafraîchie toutes les heures
-- et après chaque visite enregistrée.
-- RM-06 : couvert si le dernier passage (conforme ou partiel) date de
-- 30 jours ou moins. Le dénominateur est le nombre de showrooms ACTIFS du
-- périmètre, jamais le nombre de showrooms visités.
-- ─────────────────────────────────────────────────────────────
create materialized view kpi.kpi_couverture as
select s.ville::text                         as ville,
       coalesce(g.nom, 'Indépendant')        as groupe,
       s.animateur_id,
       count(*) filter (where s.actif)       as sites,
       count(*) filter (where s.actif and v.derniere >= kpi.aujourdhui() - 30) as couverts
from public.showrooms s
left join public.groupes g on g.id = s.groupe_id
left join lateral (
  select max(kpi.jour(debut_at)) as derniere
  from public.visites where showroom_id = s.id
) v on true
group by 1, 2, 3;

create unique index kpi_couverture_cle
  on kpi.kpi_couverture (ville, groupe, animateur_id) nulls not distinct;

create table kpi.etat (
  id          int primary key default 1 check (id = 1),
  calcule_at  timestamptz not null default now()
);
insert into kpi.etat default values;

-- ─────────────────────────────────────────────────────────────
-- ALERTES
-- RM-07 : sans_passage_30j ouverte dès qu'un showroom actif dépasse
--         30 jours sans passage (ou n'a jamais été visité) ; refermée
--         automatiquement à la visite suivante.
-- RM-08 : rdv_echu ouverte quand la date annoncée au geste 5 de la
--         dernière visite est dépassée de plus de 7 jours sans nouveau
--         passage ; refermée à la visite suivante.
-- ─────────────────────────────────────────────────────────────
-- Showrooms qui remplissent aujourd'hui la condition d'une alerte
create or replace function kpi.conditions_alertes()
returns table (showroom_id uuid, type text)
language sql stable security definer set search_path = ''
as $$
  select s.id, t.type
  from public.showrooms s
  -- dernière visite du showroom et date annoncée à son geste 5
  left join lateral (
    select kpi.jour(v.debut_at) as jour,
           case when g.realise then (g.payload->>'date_cible')::date end as cible
    from public.visites v
    left join public.visite_gestes g on g.visite_id = v.id and g.geste = 5
    where v.showroom_id = s.id
    order by v.debut_at desc limit 1
  ) d on true
  cross join lateral (values
    -- RM-07 : plus de 30 jours sans passage, ou jamais visité
    (case when d.jour is null or kpi.aujourdhui() - d.jour > 30 then 'sans_passage_30j' end),
    -- RM-08 : date annoncée dépassée de plus de 7 jours, sans passage depuis
    (case when d.cible is not null and kpi.aujourdhui() - d.cible > 7 then 'rdv_echu' end)
  ) t(type)
  where s.actif and t.type is not null
$$;

create or replace function kpi.actualiser_alertes()
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  -- refermer celles dont la condition a disparu (visite suivante, site désactivé)
  with c as materialized (select * from kpi.conditions_alertes())
  update public.alertes a set ouverte = false, resolue_at = now()
  where a.ouverte
    and not exists (select 1 from c where c.showroom_id = a.showroom_id and c.type = a.type);

  -- ouvrir les nouvelles (une seule alerte ouverte par showroom et par type)
  insert into public.alertes (showroom_id, type, niveau)
  select c.showroom_id, c.type, 'warning'
  from kpi.conditions_alertes() c
  where not exists (select 1 from public.alertes a
                    where a.ouverte and a.showroom_id = c.showroom_id and a.type = c.type);
end $$;

create unique index alertes_une_ouverte on public.alertes (showroom_id, type) where ouverte;

-- Rafraîchit la couverture et les alertes : pg_cron horaire + après chaque visite
create or replace function kpi.recalculer()
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  refresh materialized view kpi.kpi_couverture;
  perform kpi.actualiser_alertes();
  update kpi.etat set calcule_at = now();
end $$;

-- Différé à la fin de la transaction : les gestes de la visite (RM-08)
-- sont alors enregistrés par enregistrer_visite().
create or replace function kpi.apres_visite()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform kpi.recalculer();
  return null;
end $$;

create constraint trigger visites_recalcul_pilotage
  after insert on public.visites
  deferrable initially deferred
  for each row execute function kpi.apres_visite();

-- Planification : toutes les heures (brief §7) ; couvre aussi le contrôle
-- quotidien des alertes (§9), la date de Casablanca étant recalculée à
-- chaque passage. pg_cron absent (tests locaux) : on n'échoue pas.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('pilotage-horaire', '5 * * * *', 'select kpi.recalculer()');
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────
-- PILOTAGE — un appel, tout le tableau de bord (§8.4)
-- p_jours : 30, 90, ou null pour « depuis le lancement ».
-- Période glissante, bornes incluses : [aujourd'hui − p_jours ; aujourd'hui].
-- ─────────────────────────────────────────────────────────────
create or replace function public.pilotage(p_jours int default 30)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  j      date := kpi.aujourdhui();
  debut  date := case when p_jours is null then date '2000-01-01' else kpi.aujourdhui() - p_jours end;
  r      jsonb;
begin
  -- RM-11 : pilotage agrégé réservé aux rôles manager et direction
  if coalesce(public.role_courant() in ('manager', 'direction'), false) is not true then
    raise exception 'RM-11 : le pilotage est réservé aux rôles manager et direction'
      using errcode = '42501';
  end if;

  with vis as (
    select v.* from public.visites v where kpi.jour(v.debut_at) between debut and j
  ),
  verb as (
    select * from public.verbatims where kpi.jour(created_at) between debut and j
  ),
  dern as (
    select showroom_id, max(debut_at) d from public.visites group by showroom_id
  )
  select jsonb_build_object(
    'calcule_at', (select calcule_at from kpi.etat),
    'periode', jsonb_build_object('debut', case when p_jours is null then null else debut end, 'fin', j, 'jours', p_jours),
    'visites_totales', (select count(*) from vis),
    'visites_conformes', (select count(*) from vis where conforme),
    'demonstrations', (select coalesce(sum((g.payload->>'demos')::int), 0)
                       from vis join public.visite_gestes g on g.visite_id = vis.id
                       where g.geste = 3 and g.realise),
    'verbatims', (select count(*) from verb),
    'reseau', (select jsonb_build_object('sites', coalesce(sum(sites), 0), 'couverts', coalesce(sum(couverts), 0))
               from kpi.kpi_couverture),
    'par_ville', (select coalesce(jsonb_agg(jsonb_build_object('cle', ville, 'sites', sites, 'couverts', couverts)
                                            order by sites desc, ville), '[]')
                  from (select ville, sum(sites)::int sites, sum(couverts)::int couverts
                        from kpi.kpi_couverture group by ville having sum(sites) > 0) x),
    'par_groupe', (select coalesce(jsonb_agg(jsonb_build_object('cle', groupe, 'sites', sites, 'couverts', couverts)
                                             order by sites desc, groupe), '[]')
                   from (select groupe, sum(sites)::int sites, sum(couverts)::int couverts
                         from kpi.kpi_couverture group by groupe having sum(sites) > 0) x),
    'attentes', (select coalesce(jsonb_agg(jsonb_build_object('attente', a, 'citations', n) order by n desc, a), '[]')
                 from (select a, count(*)::int n from verb, unnest(verb.attentes) a
                       group by a order by n desc, a limit 5) x),
    'alertes', (select coalesce(jsonb_agg(jsonb_build_object(
                    'showroom_id', s.id, 'type', a.type, 'ouverte_le', a.created_at,
                    'derniere_visite', dern.d, 'ville', s.ville, 'groupe', coalesce(g.nom, 'Indépendant'),
                    'marque', s.marque, 'zone', s.zone, 'point_de_vente', s.point_de_vente,
                    'financeur', s.financeur)
                  order by a.type desc, dern.d asc nulls first, s.ville, s.marque), '[]')
                from public.alertes a
                join public.showrooms s on s.id = a.showroom_id
                left join public.groupes g on g.id = s.groupe_id
                left join dern on dern.showroom_id = s.id
                where a.ouverte and s.actif)
  ) into r;
  return r;
end $$;

-- ─────────────────────────────────────────────────────────────
-- EXPORT — une ligne par visite (§9), entre deux dates incluses.
-- Le CSV (UTF-8 avec BOM, séparateur « ; ») est assemblé par l'application.
-- ─────────────────────────────────────────────────────────────
create or replace function public.export_visites(p_debut date, p_fin date)
returns table (
  debut_at timestamptz, ville text, groupe text, point_de_vente text, conforme boolean,
  duree_s int, contacts int, demos int, attentes text, verbatim text
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if coalesce(public.role_courant() in ('manager', 'direction'), false) is not true then
    raise exception 'RM-11 : l''export est réservé aux rôles manager et direction'
      using errcode = '42501';
  end if;
  return query
  select v.debut_at, s.ville::text, coalesce(gr.nom, 'Indépendant'),
         s.marque || coalesce(' — ' || nullif(nullif(s.zone, '—'), ''), ' — ' || s.point_de_vente, ''),
         v.conforme, v.duree_s,
         coalesce((select jsonb_array_length(g.payload->'contacts') from public.visite_gestes g
                   where g.visite_id = v.id and g.geste = 1 and g.realise), 0),
         coalesce((select (g.payload->>'demos')::int from public.visite_gestes g
                   where g.visite_id = v.id and g.geste = 3 and g.realise), 0),
         coalesce((select array_to_string(vb.attentes, ' / ') from public.verbatims vb where vb.visite_id = v.id limit 1), ''),
         coalesce((select vb.contenu from public.verbatims vb where vb.visite_id = v.id limit 1), '')
  from public.visites v
  join public.showrooms s on s.id = v.showroom_id
  left join public.groupes gr on gr.id = s.groupe_id
  where kpi.jour(v.debut_at) between p_debut and p_fin
  order by v.debut_at;
end $$;

-- ─────────────────────────────────────────────────────────────
-- COMPTES DE PILOTAGE (siège) — hors API, comme admin.creer_compte().
-- Connexion : « Direction Animation Auto » (groupe Siège) + matricule ;
-- e-mail technique direction-<n>@agences.animation-daa.ma.
-- ─────────────────────────────────────────────────────────────
create or replace function admin.creer_compte_pilotage(p_numero int, p_matricule text, p_nom text,
                                                       p_role role_t default 'direction')
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_id   uuid := gen_random_uuid();
  v_mail text := 'direction-' || p_numero || '@agences.animation-daa.ma';
begin
  if p_role not in ('manager', 'direction') then
    raise exception 'Compte de pilotage : rôle manager ou direction';
  end if;
  if p_numero not between 1 and 3 then
    raise exception 'Compte de pilotage : numéro 1 à 3';
  end if;
  if p_matricule !~ '^[0-9]{4,}$' then
    raise exception 'Matricule : au moins 4 chiffres';
  end if;

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                          email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                          created_at, updated_at, confirmation_token, recovery_token,
                          email_change_token_new, email_change, email_change_token_current,
                          phone_change, phone_change_token, reauthentication_token)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_mail,
          extensions.crypt(p_matricule, extensions.gen_salt('bf')),
          now(), '{"provider":"email","providers":["email"]}', '{}',
          now(), now(), '', '', '', '', '', '', '', '');

  insert into auth.identities (provider_id, user_id, identity_data, provider,
                               last_sign_in_at, created_at, updated_at)
  values (v_id::text, v_id,
          jsonb_build_object('sub', v_id::text, 'email', v_mail, 'email_verified', true),
          'email', now(), now(), now());

  insert into public.profils (user_id, nom, agence, matricule, role, numero_compte)
  values (v_id, p_nom, 'Direction Animation Auto', p_matricule, p_role, p_numero);

  return v_mail;
end $$;

-- ─────────────────────────────────────────────────────────────
-- DROITS — rien n'est accordé automatiquement sur ce projet
-- ─────────────────────────────────────────────────────────────
revoke all on all tables in schema kpi from public, anon, authenticated;
revoke all on all functions in schema kpi from public, anon, authenticated;
revoke all on function admin.creer_compte_pilotage(int, text, text, role_t) from public, anon, authenticated;

revoke all on function public.pilotage(int) from public, anon;
grant execute on function public.pilotage(int) to authenticated;
revoke all on function public.export_visites(date, date) from public, anon;
grant execute on function public.export_visites(date, date) to authenticated;

grant usage on schema kpi to service_role;
grant select on all tables in schema kpi to service_role;

-- État initial : couverture calculée et alertes ouvertes dès l'application
select kpi.recalculer();
