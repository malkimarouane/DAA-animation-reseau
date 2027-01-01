-- ═════════════════════════════════════════════════════════════════════
-- Vendeurs ambassadeurs (1er janv. 2027)
-- Mesure l'usage réel du simulateur /simu/ par vendeur, pour que
-- l'ambassadeur se désigne lui-même.
--   vendeurs             une personne, rattachée à un point de vente
--   vendeur_jetons       un jeton par QR personnel ou par téléphone identifié
--   vendeur_simulations  une ligne par simulation ; AUCUNE donnée du client
--                        (ni prix, ni avance, ni profil)
-- Additif : aucune table ni fonction existante n'est modifiée.
-- Les tables ne sont pas exposées à l'API : tout passe par les fonctions.
-- ═════════════════════════════════════════════════════════════════════

create table if not exists public.vendeurs (
  id           uuid primary key default gen_random_uuid(),
  showroom_id  uuid not null references public.showrooms(id),
  nom          text not null check (char_length(nom) between 2 and 80),
  telephone    text unique check (telephone ~ '^\+212[5-7][0-9]{8}$'),
  origine      text not null check (origine in ('visite', 'affichette')),
  invite_par   uuid references auth.users(id),
  reference    date not null,        -- jour de la visite (ou de l'inscription par l'affichette)
  ouvert_at    timestamptz,          -- première ouverture identifiée du simulateur
  created_at   timestamptz not null default now()
);
create index if not exists vendeurs_showroom on public.vendeurs (showroom_id);

-- nom et téléphone tels que saisis avec CE jeton : connaître le numéro de
-- quelqu'un ne permet donc jamais d'obtenir son nom.
create table if not exists public.vendeur_jetons (
  jeton        uuid primary key,
  vendeur_id   uuid not null references public.vendeurs(id) on delete cascade,
  nom          text not null,
  telephone    text,
  created_at   timestamptz not null default now()
);
create index if not exists vendeur_jetons_vendeur on public.vendeur_jetons (vendeur_id);

create table if not exists public.vendeur_simulations (
  id           uuid primary key,     -- généré par le téléphone : un renvoi ne compte pas double
  vendeur_id   uuid not null references public.vendeurs(id) on delete cascade,
  faite_at     timestamptz not null,
  pdf_at       timestamptz,
  recue_at     timestamptz not null default now()
);
create index if not exists vendeur_simulations_vendeur on public.vendeur_simulations (vendeur_id, faite_at desc);

alter table public.vendeurs            enable row level security;
alter table public.vendeur_jetons      enable row level security;
alter table public.vendeur_simulations enable row level security;
revoke all on public.vendeurs, public.vendeur_jetons, public.vendeur_simulations from public, anon, authenticated;
grant all on public.vendeurs, public.vendeur_jetons, public.vendeur_simulations to service_role;

-- ─────────────────────────────────────────────────────────────
-- LES RÉGLAGES — le seul endroit où changer les seuils
-- ─────────────────────────────────────────────────────────────
create or replace function kpi.reglages_ambassadeur()
returns table (periode_jours int, seuil_simulations int, jours_differents int, delai_apres_visite int)
language sql immutable set search_path = ''
as $$ select 30, 5, 3, 14 $$;

create or replace function kpi.nom_normalise(t text)
returns text language sql immutable set search_path = ''
as $$ select lower(regexp_replace(trim(t), '\s+', ' ', 'g')) $$;

create or replace function kpi.lieu_showroom(p_id uuid)
returns text language sql stable security definer set search_path = ''
as $$
  select s.marque || coalesce(' — ' || nullif(nullif(s.zone, '—'), ''), ' — ' || s.point_de_vente, '')
  from public.showrooms s where s.id = p_id
$$;

-- ─────────────────────────────────────────────────────────────
-- CLASSEMENT
-- Une simulation compte si elle date des 30 derniers jours et n'a pas été
-- faite un jour de visite du point de vente (c'est la démonstration).
-- ─────────────────────────────────────────────────────────────
create or replace function kpi.classement_vendeurs()
returns table (id uuid, showroom_id uuid, nom text, telephone text, origine text, reference date, ouvert_at timestamptz,
               simulations int, jours int, pdf int, derniere timestamptz, confirmation date, statut text)
language sql stable security definer set search_path = ''
as $$
  with r as (select * from kpi.reglages_ambassadeur()),
  u as (
    select v.id, count(s.id)::int simulations, count(distinct kpi.jour(s.faite_at))::int jours,
           count(s.pdf_at)::int pdf, max(s.faite_at) derniere,
           coalesce(bool_or(kpi.jour(s.faite_at) >= v.reference + r.delai_apres_visite), false) spontanee
    from public.vendeurs v cross join r
    left join public.vendeur_simulations s
      on s.vendeur_id = v.id
     and kpi.jour(s.faite_at) > kpi.aujourdhui() - r.periode_jours
     and not (v.origine = 'visite' and kpi.jour(s.faite_at) = v.reference)
     and not exists (select 1 from public.visites x
                     where x.showroom_id = v.showroom_id and kpi.jour(x.debut_at) = kpi.jour(s.faite_at))
    group by v.id
  )
  select v.id, v.showroom_id, v.nom, v.telephone, v.origine, v.reference, v.ouvert_at,
         u.simulations, u.jours, u.pdf, u.derniere,
         case when not u.spontanee then v.reference + r.delai_apres_visite end,
         case when u.simulations >= r.seuil_simulations and u.jours >= r.jours_differents and u.spontanee then 'ambassadeur'
              when u.simulations > 0 then 'encourager'
              else 'silencieux' end
  from public.vendeurs v join u on u.id = v.id cross join r
$$;

-- Direction et managers : la liste complète, avec le téléphone
create or replace function public.vendeurs_classement()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if coalesce(public.role_courant() in ('manager', 'direction'), false) is not true then
    raise exception 'RM-11 : le pilotage est réservé aux rôles manager et direction' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'calcule_at', now(),
    'reglages', (select to_jsonb(r) from kpi.reglages_ambassadeur() r),
    'vendeurs', (select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('lieu', kpi.lieu_showroom(c.showroom_id), 'ville', s.ville)
                          order by c.simulations desc, c.pdf desc, c.nom), '[]')
                 from kpi.classement_vendeurs() c join public.showrooms s on s.id = c.showroom_id));
end $$;

-- Terrain : le statut des vendeurs avant le passage, sans téléphone
create or replace function public.vendeurs_terrain()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if public.role_courant() is null then raise exception 'Session expirée' using errcode = '28000'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'showroom_id', c.showroom_id, 'nom', c.nom, 'statut', c.statut,
            'simulations', c.simulations, 'ouvert', c.ouvert_at is not null) order by c.simulations desc, c.nom), '[]')
          from kpi.classement_vendeurs() c);
end $$;

-- ─────────────────────────────────────────────────────────────
-- QR PERSONNEL — créé par le commercial pendant la visite.
-- Le jeton naît sur son téléphone (hors réseau compris) : le vendeur peut
-- donc s'être inscrit avec ce jeton avant que l'invitation n'arrive ici.
-- ─────────────────────────────────────────────────────────────
create or replace function public.inviter_vendeur(p_jeton uuid, p_showroom uuid, p_nom text, p_le timestamptz)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_nom text := regexp_replace(trim(p_nom), '\s+', ' ', 'g');
  v_le  date := kpi.jour(least(coalesce(p_le, now()), now()));
  v_id  uuid;
begin
  if public.role_courant() is null then raise exception 'Session expirée' using errcode = '28000'; end if;

  select vendeur_id into v_id from public.vendeur_jetons where jeton = p_jeton;
  if v_id is not null then
    update public.vendeurs set origine = 'visite', invite_par = auth.uid(), reference = v_le
    where id = v_id and invite_par is null;
    return jsonb_build_object('statut', 'deja_recue');
  end if;

  select v.id into v_id from public.vendeurs v
  where v.showroom_id = p_showroom and kpi.nom_normalise(v.nom) = kpi.nom_normalise(v_nom)
  order by v.created_at limit 1;
  if v_id is null then
    insert into public.vendeurs (showroom_id, nom, origine, invite_par, reference)
    values (p_showroom, v_nom, 'visite', auth.uid(), v_le) returning id into v_id;
  end if;
  insert into public.vendeur_jetons (jeton, vendeur_id, nom, telephone) values (p_jeton, v_id, v_nom, null);
  return jsonb_build_object('statut', 'enregistree');
end $$;

-- ─────────────────────────────────────────────────────────────
-- CÔTÉ VENDEUR — appelé sans connexion par /simu/
-- ─────────────────────────────────────────────────────────────
create or replace function public.simu_showrooms()
returns table (id uuid, ville text, nom text)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.ville::text, s.marque || ' — ' || coalesce(nullif(s.point_de_vente, ''), nullif(s.zone, '—'), s.code)
  from public.showrooms s where s.actif order by 2, 3
$$;

create or replace function public.simu_profil(p_jeton uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('nom', j.nom, 'telephone', j.telephone, 'showroom_id', v.showroom_id, 'lieu', kpi.lieu_showroom(v.showroom_id))
  from public.vendeur_jetons j join public.vendeurs v on v.id = j.vendeur_id where j.jeton = p_jeton
$$;

create or replace function public.simu_inscrire(p_jeton uuid, p_nom text, p_showroom uuid, p_telephone text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_nom text := regexp_replace(trim(p_nom), '\s+', ' ', 'g');
  a public.vendeurs;   -- la personne déjà liée au jeton (QR personnel)
  b public.vendeurs;   -- la personne déjà connue par ce téléphone
begin
  if p_jeton is null or coalesce(p_telephone, '') !~ '^\+212[5-7][0-9]{8}$' or coalesce(char_length(v_nom), 0) not between 2 and 80
     or not exists (select 1 from public.showrooms where id = p_showroom and actif) then
    raise exception 'Nom, point de vente ou téléphone invalide' using errcode = '22023';
  end if;
  -- fonction ouverte sans connexion : coupe-circuit contre les envois en masse
  if (select count(*) from public.vendeur_jetons where created_at > now() - interval '1 hour') >= 300 then
    raise exception 'Trop d''inscriptions, réessayez plus tard' using errcode = '53400';
  end if;
  perform pg_advisory_xact_lock(hashtext('vendeur' || p_telephone));

  select v.* into a from public.vendeur_jetons j join public.vendeurs v on v.id = j.vendeur_id where j.jeton = p_jeton;
  select v.* into b from public.vendeurs v where v.telephone = p_telephone;

  -- invité par son nom, puis venu par l'affichette : c'est la même personne
  if a.id is null and b.id is null then
    select v.* into a from public.vendeurs v
    where v.showroom_id = p_showroom and v.telephone is null and kpi.nom_normalise(v.nom) = kpi.nom_normalise(v_nom)
    order by v.created_at limit 1;
  end if;

  if b.id is not null and a.id is not null and a.id <> b.id and a.telephone is null then
    -- deux fiches pour une personne : tout passe sur celle du téléphone
    update public.vendeur_jetons set vendeur_id = b.id where vendeur_id = a.id;
    update public.vendeur_simulations set vendeur_id = b.id where vendeur_id = a.id;
    update public.vendeurs set origine = a.origine, invite_par = coalesce(b.invite_par, a.invite_par), reference = least(a.reference, b.reference)
    where id = b.id;
    delete from public.vendeurs where id = a.id;
  end if;

  if b.id is not null then
    update public.vendeurs set showroom_id = p_showroom, ouvert_at = coalesce(ouvert_at, now()) where id = b.id;
  elsif a.id is not null then
    update public.vendeurs set nom = v_nom, telephone = p_telephone, showroom_id = p_showroom, ouvert_at = coalesce(ouvert_at, now()) where id = a.id;
    b := a;
  else
    insert into public.vendeurs (showroom_id, nom, telephone, origine, reference, ouvert_at)
    values (p_showroom, v_nom, p_telephone, 'affichette', kpi.aujourdhui(), now()) returning * into b;
  end if;

  insert into public.vendeur_jetons as j (jeton, vendeur_id, nom, telephone) values (p_jeton, b.id, v_nom, p_telephone)
  on conflict (jeton) do update set vendeur_id = excluded.vendeur_id, nom = excluded.nom, telephone = excluded.telephone;
  return jsonb_build_object('statut', 'ok');
end $$;

-- p = [{ id, faite_at, pdf_at }]. Renvoyer deux fois la même ligne ne compte qu'une fois.
create or replace function public.simu_usage(p_jeton uuid, p jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  select vendeur_id into v_id from public.vendeur_jetons where jeton = p_jeton;
  if v_id is null then return jsonb_build_object('statut', 'inconnu'); end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 100 then raise exception 'Envoi invalide' using errcode = '22023'; end if;
  if (select count(*) from public.vendeur_simulations where vendeur_id = v_id and recue_at > now() - interval '1 day') >= 300 then
    return jsonb_build_object('statut', 'ok');
  end if;
  insert into public.vendeur_simulations as s (id, vendeur_id, faite_at, pdf_at)
  select distinct on (x.id) x.id, v_id, least(x.faite_at, now()),
         case when x.pdf_at is not null then least(x.pdf_at, now()) end -- least() ignore les NULL
  from jsonb_to_recordset(p) x(id uuid, faite_at timestamptz, pdf_at timestamptz)
  where x.id is not null and x.faite_at > now() - interval '60 days'
  order by x.id, x.pdf_at nulls last
  on conflict (id) do update set pdf_at = coalesce(s.pdf_at, excluded.pdf_at) where s.vendeur_id = excluded.vendeur_id;
  update public.vendeurs set ouvert_at = now() where id = v_id and ouvert_at is null;
  return jsonb_build_object('statut', 'ok');
end $$;

-- ─────────────────────────────────────────────────────────────
-- DROITS
-- ─────────────────────────────────────────────────────────────
revoke all on function kpi.reglages_ambassadeur(), kpi.nom_normalise(text), kpi.lieu_showroom(uuid), kpi.classement_vendeurs() from public, anon, authenticated;
revoke all on function public.vendeurs_classement(), public.vendeurs_terrain(), public.inviter_vendeur(uuid, uuid, text, timestamptz) from public, anon;
grant execute on function public.vendeurs_classement(), public.vendeurs_terrain(), public.inviter_vendeur(uuid, uuid, text, timestamptz) to authenticated;
revoke all on function public.simu_showrooms(), public.simu_profil(uuid), public.simu_inscrire(uuid, text, uuid, text), public.simu_usage(uuid, jsonb) from public;
grant execute on function public.simu_showrooms(), public.simu_profil(uuid), public.simu_inscrire(uuid, text, uuid, text), public.simu_usage(uuid, jsonb) to anon, authenticated;
notify pgrst, 'reload schema';
