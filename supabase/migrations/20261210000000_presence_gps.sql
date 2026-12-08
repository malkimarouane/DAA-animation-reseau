-- ═════════════════════════════════════════════════════════════
-- Contrôle de présence GPS (décision du 8 déc. 2026)
--
-- RM-05 révisée : la présence est confirmée si le téléphone est à 100 m
-- ou moins du point de vente (au lieu de 3 000 m), avec une mesure GPS
-- d'une précision de 100 m ou mieux. Trois résultats :
--   present          distance ≤ 100 m, précision ≤ 100 m
--   hors_perimetre   distance > 100 m, précision ≤ 100 m
--   non_verifiable   précision insuffisante, position refusée ou indisponible,
--                    ou point de vente sans coordonnées
-- La position du collaborateur n'est toujours pas conservée avec la visite :
-- seuls le résultat, la distance, la précision et l'heure de la mesure le sont.
--
-- Repli pour les points de vente sans coordonnées : la mesure prise sur place
-- est proposée comme position du point de vente (table positions_proposees).
-- Elle ne devient la référence qu'après validation par la direction ou un
-- manager. C'est la position du showroom, pas un suivi du collaborateur.
-- ═════════════════════════════════════════════════════════════

-- ── Visites : résultat détaillé du contrôle ──────────────────
alter table public.visites
  add column if not exists presence_statut text
    check (presence_statut in ('present', 'hors_perimetre', 'non_verifiable')),
  add column if not exists presence_at timestamptz,
  add column if not exists precision_m int check (precision_m is null or precision_m >= 0),
  add column if not exists presence_motif text;
comment on column public.visites.presence_statut is
  'Contrôle GPS (RM-05 révisée, 100 m). NULL = contrôle non effectué.';

-- ── Points de vente : origine et fiabilité des coordonnées ───
alter table public.showrooms
  add column if not exists geo_source text check (geo_source in ('geocodage', 'terrain', 'manuel')),
  add column if not exists geo_confiance text check (geo_confiance in ('elevee', 'moyenne', 'faible')),
  add column if not exists geo_valide_at timestamptz,
  add column if not exists geo_valide_par uuid references auth.users(id);

-- Un même site (adresse) porte souvent plusieurs marques : une seule position.
create or replace function public.cle_site(s public.showrooms)
returns text language sql immutable
as $$ select lower(coalesce(s.point_de_vente, s.code) || '|' || coalesce(s.adresse, '') || '|' || s.ville::text) $$;

-- ── Repli : position relevée sur place, à valider ────────────
create table if not exists public.positions_proposees (
  id           uuid primary key default gen_random_uuid(),
  showroom_id  uuid not null references public.showrooms(id),
  visite_id    uuid references public.visites(id) on delete set null,
  lat          numeric(9,6) not null check (lat between 20 and 36.5),
  lng          numeric(9,6) not null check (lng between -17.5 and -0.9),
  precision_m  int not null check (precision_m between 0 and 100),
  mesuree_at   timestamptz not null,
  proposee_par uuid not null references auth.users(id) default auth.uid(),
  created_at   timestamptz not null default now(),
  statut       text not null default 'a_valider'
                 check (statut in ('a_valider', 'validee', 'rejetee', 'remplacee')),
  traitee_par  uuid references auth.users(id),
  traitee_at   timestamptz
);
create index if not exists positions_proposees_statut on public.positions_proposees (statut, created_at);

alter table public.positions_proposees enable row level security;
drop policy if exists positions_insertion_soi on public.positions_proposees;
create policy positions_insertion_soi on public.positions_proposees
  for insert with check (proposee_par = auth.uid());
drop policy if exists positions_lecture on public.positions_proposees;
create policy positions_lecture on public.positions_proposees
  for select using (proposee_par = auth.uid() or public.role_courant() in ('manager', 'direction'));
-- le projet n'accorde aucun droit automatique : GRANT explicites
grant select, insert on public.positions_proposees to authenticated;
grant all on public.positions_proposees to service_role;

-- ── Synchronisation : enregistrer_visite accepte le contrôle ─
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
  v_statut    text := nullif(p->>'presence_statut', '');
  v_pos       jsonb := p->'position_proposee';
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

  -- RM-03
  if exists (select 1 from jsonb_array_elements(v_gestes) x
             where (x->>'geste')::int = 1 and (x->>'realise')::boolean
               and coalesce(jsonb_array_length(x->'payload'->'contacts'), 0) < 1) then
    raise exception 'RM-03 : le geste 1 exige au moins un contact nominatif';
  end if;

  -- RM-04
  if exists (select 1 from jsonb_array_elements(v_gestes) x
             where (x->>'geste')::int = 3 and (x->>'realise')::boolean
               and (coalesce((x->'payload'->>'demos')::int, 0) < 1
                    or coalesce(trim(x->'payload'->>'modele'), '') = '')) then
    raise exception 'RM-04 : le geste 3 exige une démonstration et le modèle du véhicule';
  end if;

  -- RM-05 révisée : un statut inconnu est ramené à « non vérifiable »
  if v_statut is not null and v_statut not in ('present', 'hors_perimetre', 'non_verifiable') then
    v_statut := 'non_verifiable';
  end if;

  insert into visites (id, showroom_id, user_id, debut_at, fin_at, motif,
                       conforme, presence_geo, distance_m, sync_status,
                       presence_statut, presence_at, precision_m, presence_motif)
  values (v_id, v_showroom, auth.uid(),
          (p->>'debut_at')::timestamptz, (p->>'fin_at')::timestamptz,
          coalesce(p->>'motif', 'signature'),
          v_conforme,
          coalesce(v_statut = 'present', (p->>'presence_geo')::boolean, false),
          (p->>'distance_m')::int,
          'synced',
          v_statut,
          (p->>'presence_at')::timestamptz,
          (p->>'precision_m')::int,
          nullif(p->>'presence_motif', ''));

  -- Repli : point de vente sans coordonnées → position proposée, à valider
  if v_pos is not null and jsonb_typeof(v_pos) = 'object'
     and exists (select 1 from showrooms where id = v_showroom and lat is null) then
    insert into positions_proposees (showroom_id, visite_id, lat, lng, precision_m, mesuree_at, proposee_par)
    values (v_showroom, v_id, (v_pos->>'lat')::numeric, (v_pos->>'lng')::numeric,
            (v_pos->>'precision_m')::int, coalesce((v_pos->>'at')::timestamptz, (p->>'debut_at')::timestamptz),
            auth.uid());
  end if;

  for g in select * from jsonb_array_elements(v_gestes) loop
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
revoke all on function public.enregistrer_visite(jsonb) from public, anon;
grant execute on function public.enregistrer_visite(jsonb) to authenticated;

-- ── Validation d'une position proposée (direction / manager) ─
create or replace function public.valider_position(p_id uuid, p_accepter boolean)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  pp     public.positions_proposees;
  v_cle  text;
  v_nb   int := 0;
begin
  if coalesce(public.role_courant() in ('manager', 'direction'), false) is not true then
    raise exception 'La validation des positions est réservée aux rôles manager et direction'
      using errcode = '42501';
  end if;
  select * into pp from public.positions_proposees where id = p_id for update;
  if not found or pp.statut <> 'a_valider' then
    raise exception 'Position introuvable ou déjà traitée';
  end if;
  select public.cle_site(s) into v_cle from public.showrooms s where s.id = pp.showroom_id;

  if p_accepter then
    -- toutes les marques du même site reçoivent la position
    update public.showrooms s
       set lat = pp.lat, lng = pp.lng, geo_source = 'terrain', geo_confiance = 'elevee',
           geo_valide_at = now(), geo_valide_par = auth.uid()
     where public.cle_site(s) = v_cle;
    get diagnostics v_nb = row_count;
    update public.positions_proposees
       set statut = 'validee', traitee_par = auth.uid(), traitee_at = now()
     where id = p_id;
    -- les autres propositions du même site deviennent sans objet
    update public.positions_proposees q
       set statut = 'remplacee', traitee_par = auth.uid(), traitee_at = now()
      from public.showrooms s
     where q.showroom_id = s.id and q.statut = 'a_valider' and q.id <> p_id
       and public.cle_site(s) = v_cle;
  else
    update public.positions_proposees
       set statut = 'rejetee', traitee_par = auth.uid(), traitee_at = now()
     where id = p_id;
  end if;
  return jsonb_build_object('id', p_id, 'accepte', p_accepter, 'showrooms_mis_a_jour', v_nb);
end $$;
revoke all on function public.valider_position(uuid, boolean) from public, anon;
grant execute on function public.valider_position(uuid, boolean) to authenticated;

-- ── Pilotage : bloc « contrôle de présence » ─────────────────
create or replace function public.pilotage_presence(p_jours int default 30)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  j     date := kpi.aujourdhui();
  debut date := case when p_jours is null then date '2000-01-01' else kpi.aujourdhui() - p_jours end;
  r     jsonb;
begin
  if coalesce(public.role_courant() in ('manager', 'direction'), false) is not true then
    raise exception 'RM-11 : le pilotage est réservé aux rôles manager et direction'
      using errcode = '42501';
  end if;
  with vis as (
    select v.* from public.visites v where kpi.jour(v.debut_at) between debut and j
  ),
  sites as (
    select public.cle_site(s) cle, bool_or(s.lat is not null) geo
    from public.showrooms s where s.actif group by 1
  )
  select jsonb_build_object(
    'visites', (select count(*) from vis),
    'present', (select count(*) from vis where presence_statut = 'present'),
    'hors_perimetre', (select count(*) from vis where presence_statut = 'hors_perimetre'),
    'non_verifiable', (select count(*) from vis where presence_statut = 'non_verifiable'),
    'non_effectue', (select count(*) from vis where presence_statut is null),
    'sites', (select count(*) from sites),
    'sites_geolocalises', (select count(*) from sites where geo),
    'a_valider', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', q.id, 'showroom_id', q.showroom_id, 'point_de_vente', coalesce(s.point_de_vente, s.marque),
        'adresse', s.adresse, 'ville', s.ville, 'lat', q.lat, 'lng', q.lng, 'precision_m', q.precision_m,
        'mesuree_at', q.mesuree_at, 'par', coalesce(pr.nom, '—'), 'agence', pr.agence)
        order by q.created_at), '[]')
      from public.positions_proposees q
      join public.showrooms s on s.id = q.showroom_id
      left join public.profils pr on pr.user_id = q.proposee_par
      where q.statut = 'a_valider' and s.lat is null)
  ) into r;
  return r;
end $$;
revoke all on function public.pilotage_presence(int) from public, anon;
grant execute on function public.pilotage_presence(int) to authenticated;
