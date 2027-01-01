-- ═════════════════════════════════════════════════════════════════════
-- Compteur anonyme du simulateur des vendeurs (2 janv. 2027)
-- Deux totaux pour le cockpit Direction : simulations faites et PDF
-- partagés dans /simu/, par jour et par mois.
--   simu_compteur   une ligne par événement : un numéro tiré au hasard,
--                   le type et l'heure. NI vendeur, NI showroom, NI
--                   téléphone, NI client, NI montant.
-- Additif : aucune table ni fonction existante n'est modifiée.
-- Indépendant du suivi par vendeur (PR 16, en attente).
-- La table n'est pas exposée à l'API : tout passe par les deux fonctions.
-- ═════════════════════════════════════════════════════════════════════

create table if not exists public.simu_compteur (
  id        uuid primary key,   -- tiré par le téléphone pour chaque événement : un renvoi ne compte pas double
  type      text not null check (type in ('simulation', 'pdf')),
  fait_at   timestamptz not null,
  recu_at   timestamptz not null default now()
);
create index if not exists simu_compteur_recu on public.simu_compteur (recu_at);

alter table public.simu_compteur enable row level security;
revoke all on public.simu_compteur from public, anon, authenticated;
grant all on public.simu_compteur to service_role;

-- Appelée sans connexion par /simu/. p = [{ id, type, fait_at }], 100 au plus.
-- Les lignes invalides sont ignorées, pour ne jamais bloquer la file d'un téléphone.
create or replace function public.simu_compter(p jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 100 then
    raise exception 'Envoi invalide' using errcode = '22023';
  end if;
  -- fonction ouverte à tous : coupe-circuit contre les envois en masse (le téléphone réessaiera)
  if (select count(*) from public.simu_compteur where recu_at > now() - interval '1 hour') >= 5000 then
    raise exception 'Trop d''envois, réessayez plus tard' using errcode = '53400';
  end if;
  insert into public.simu_compteur (id, type, fait_at)
  select x.id, x.type, least(x.fait_at, now())   -- horloge du téléphone en avance
  from jsonb_to_recordset(p) x(id uuid, type text, fait_at timestamptz)
  where x.id is not null and x.type in ('simulation', 'pdf') and x.fait_at > now() - interval '60 days'
  on conflict (id) do nothing;
  return jsonb_build_object('statut', 'ok');
end $$;

-- Lue par le cockpit : un total par jour (Africa/Casablanca). Les jours à zéro sont absents.
create or replace function public.simu_compteurs()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if coalesce(public.role_courant() in ('manager', 'direction'), false) is not true then
    raise exception 'RM-11 : le pilotage est réservé aux rôles manager et direction' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'aujourdhui', kpi.aujourdhui(),
    'jours', (select coalesce(jsonb_agg(jsonb_build_object('jour', x.jour, 'simulations', x.s, 'pdf', x.p) order by x.jour), '[]')
              from (select kpi.jour(fait_at) jour, count(*) filter (where type = 'simulation') s, count(*) filter (where type = 'pdf') p
                    from public.simu_compteur group by 1) x));
end $$;

revoke all on function public.simu_compter(jsonb) from public;
grant execute on function public.simu_compter(jsonb) to anon, authenticated;
revoke all on function public.simu_compteurs() from public, anon;
grant execute on function public.simu_compteurs() to authenticated;
notify pgrst, 'reload schema';
