-- ═════════════════════════════════════════════════════════════════════
-- Lot 3 — Les outils : reporting mensuel automatisé (brief §9)
--
-- Le 1er de chaque mois à 06:00 (heure de Casablanca), pg_cron génère le
-- CSV du mois écoulé (une ligne par visite, UTF-8 avec BOM, séparateur « ; »,
-- même format que l'export de l'onglet Pilotage) et l'archive dans
-- kpi.rapports_mensuels. La direction le télécharge depuis le Pilotage.
-- L'envoi par e-mail aux destinataires_reporting est assuré par l'edge
-- function « rapport-mensuel » une fois un fournisseur d'e-mail choisi.
--
-- Simulateur, fiche argumentaire et PLV fonctionnent dans l'application,
-- hors connexion : ils n'ont besoin d'aucun objet en base.
--
-- Projet créé SANS droits API automatiques : GRANT explicites en fin de fichier.
-- Une migration par lot : ne jamais modifier ce fichier une fois livré.
-- ═════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────────────
-- DESTINATAIRES DU REPORTING — gérés par l'éditeur SQL (siège)
-- ─────────────────────────────────────────────────────────────
create table public.destinataires_reporting (
  id          uuid primary key default gen_random_uuid(),
  email       text not null unique check (email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  nom         text,
  actif       boolean not null default true,
  created_at  timestamptz not null default now()
);
alter table public.destinataires_reporting enable row level security;

-- RM-11 : lecture réservée au pilotage ; écriture par l'éditeur SQL uniquement
create policy destinataires_lecture_pilotage on public.destinataires_reporting
  for select to authenticated
  using (coalesce(public.role_courant() in ('manager', 'direction'), false));

-- ─────────────────────────────────────────────────────────────
-- ARCHIVE DES RAPPORTS — schéma kpi, non exposé à l'API
-- ─────────────────────────────────────────────────────────────
create table kpi.rapports_mensuels (
  mois          date primary key check (extract(day from mois) = 1),  -- 1er jour du mois couvert
  genere_at     timestamptz not null default now(),
  lignes        int not null,
  csv           text not null,
  envoye_at     timestamptz,
  envoi_erreur  text
);

-- ─────────────────────────────────────────────────────────────
-- LIGNES D'EXPORT — une seule définition pour l'export à la demande
-- (export_visites) et le rapport automatique.
-- ─────────────────────────────────────────────────────────────
create or replace function kpi.lignes_export(p_debut date, p_fin date)
returns table (
  debut_at timestamptz, ville text, groupe text, point_de_vente text, conforme boolean,
  duree_s int, contacts int, demos int, attentes text, verbatim text
)
language sql stable security definer set search_path = ''
as $$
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
  order by v.debut_at
$$;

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
  return query select * from kpi.lignes_export(p_debut, p_fin);
end $$;

-- Champ CSV : même règle que champCsv() côté application
create or replace function kpi.champ_csv(x text)
returns text language sql immutable set search_path = ''
as $$
  select case when s ~ '[;"]' or s <> btrim(s) then '"' || replace(s, '"', '""') || '"' else s end
  from (select regexp_replace(coalesce(x, ''), '\r?\n', ' ', 'g') as s) t
$$;

-- ─────────────────────────────────────────────────────────────
-- GÉNÉRATION — §9 : une ligne par visite du mois p_mois
-- ─────────────────────────────────────────────────────────────
create or replace function kpi.generer_rapport(p_mois date)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v_debut date := date_trunc('month', p_mois)::date;
  v_fin   date := (date_trunc('month', p_mois) + interval '1 month - 1 day')::date;
  v_csv   text;
  v_n     int;
begin
  select count(*),
         chr(65279) || 'Date;Heure;Ville;Groupe;Point de vente;Conforme;Duree_s;Contacts;Demos;Attentes;Verbatim' || E'\r\n'
         || coalesce(string_agg(
              concat_ws(';',
                to_char(l.debut_at at time zone 'Africa/Casablanca', 'DD/MM/YYYY'),
                to_char(l.debut_at at time zone 'Africa/Casablanca', 'HH24:MI'),
                kpi.champ_csv(l.ville), kpi.champ_csv(l.groupe), kpi.champ_csv(l.point_de_vente),
                case when l.conforme then 'Oui' else 'Non' end,
                l.duree_s, l.contacts, l.demos,
                kpi.champ_csv(l.attentes), kpi.champ_csv(l.verbatim)) || E'\r\n',
              '' order by l.debut_at), '')
    into v_n, v_csv
  from kpi.lignes_export(v_debut, v_fin) l;

  insert into kpi.rapports_mensuels (mois, lignes, csv)
  values (v_debut, v_n, v_csv)
  on conflict (mois) do update
    set lignes = excluded.lignes, csv = excluded.csv, genere_at = now(),
        envoye_at = null, envoi_erreur = null;
  return v_n;
end $$;

-- Appelée toutes les heures le 1er du mois : produit le rapport du mois écoulé
-- à partir de 06:00 heure de Casablanca (pg_cron tourne en UTC et le décalage
-- du Maroc varie dans l'année). Idempotente : ne régénère pas un rapport existant.
create or replace function kpi.rapport_mensuel_auto()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_local timestamp := now() at time zone 'Africa/Casablanca';
  v_mois  date := (date_trunc('month', v_local) - interval '1 month')::date;
begin
  if extract(day from v_local) <> 1 or extract(hour from v_local) < 6 then return; end if;
  if exists (select 1 from kpi.rapports_mensuels where mois = v_mois) then return; end if;
  perform kpi.generer_rapport(v_mois);
end $$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    -- 1er du mois, chaque heure de 04:00 à 08:00 UTC : couvre 06:00 à Casablanca en UTC+0 comme en UTC+1
    perform cron.schedule('rapport-mensuel', '0 4-8 1 * *', 'select kpi.rapport_mensuel_auto()');
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────
-- RPC DU PILOTAGE (RM-11 : manager et direction)
-- ─────────────────────────────────────────────────────────────
create or replace function public.rapports_mensuels()
returns table (mois date, genere_at timestamptz, lignes int, envoye_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if coalesce(public.role_courant() in ('manager', 'direction'), false) is not true then
    raise exception 'RM-11 : le reporting est réservé aux rôles manager et direction' using errcode = '42501';
  end if;
  return query select r.mois, r.genere_at, r.lignes, r.envoye_at
               from kpi.rapports_mensuels r order by r.mois desc limit 24;
end $$;

create or replace function public.rapport_mensuel_csv(p_mois date)
returns text
language plpgsql stable security definer set search_path = ''
as $$
declare v text;
begin
  if coalesce(public.role_courant() in ('manager', 'direction'), false) is not true then
    raise exception 'RM-11 : le reporting est réservé aux rôles manager et direction' using errcode = '42501';
  end if;
  select r.csv into v from kpi.rapports_mensuels r where r.mois = date_trunc('month', p_mois)::date;
  return v;
end $$;

-- ─────────────────────────────────────────────────────────────
-- DROITS — rien n'est accordé automatiquement sur ce projet
-- ─────────────────────────────────────────────────────────────
revoke all on table kpi.rapports_mensuels from public, anon, authenticated;
revoke all on function kpi.lignes_export(date, date), kpi.champ_csv(text), kpi.generer_rapport(date),
  kpi.rapport_mensuel_auto() from public, anon, authenticated;

revoke all on table public.destinataires_reporting from public, anon, authenticated;
grant select on table public.destinataires_reporting to authenticated;

revoke all on function public.rapports_mensuels(), public.rapport_mensuel_csv(date) from public, anon;
grant execute on function public.rapports_mensuels(), public.rapport_mensuel_csv(date) to authenticated;

-- l'edge function d'envoi (clé service_role) lit l'archive et la marque envoyée
grant select, update (envoye_at, envoi_erreur) on table kpi.rapports_mensuels to service_role;
grant select on table public.destinataires_reporting to service_role;
