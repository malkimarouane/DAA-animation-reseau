-- ═════════════════════════════════════════════════════════════════════
-- Cockpit Direction (8 déc. 2026)
-- Une seule RPC, en lecture seule, qui complète pilotage() et
-- pilotage_presence() : comparaison avec la période précédente, tendance
-- sur 12 semaines, qualité du protocole (gestes, motifs, durée médiane),
-- activité par commercial, ventilation par financeur, derniers verbatims
-- et points de vente les plus suivis.
-- Aucune table, aucun trigger, aucune écriture : additif et réversible
-- (drop function public.cockpit(int)).
-- Mêmes conventions que le lot 2 : fuseau Africa/Casablanca, période
-- glissante bornes incluses, RM-11 (manager et direction uniquement).
-- ═════════════════════════════════════════════════════════════════════

create or replace function public.cockpit(p_jours int default 30)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  j       date := kpi.aujourdhui();
  debut   date := case when p_jours is null then date '2000-01-01' else kpi.aujourdhui() - p_jours end;
  -- période précédente de même longueur : [debut − p_jours − 1 ; debut − 1]
  p_debut date := case when p_jours is null then null else kpi.aujourdhui() - 2 * p_jours - 1 end;
  p_fin   date := case when p_jours is null then null else kpi.aujourdhui() - p_jours - 1 end;
  lundi   date := date_trunc('week', kpi.aujourdhui())::date;
  resultat jsonb;
begin
  if coalesce(public.role_courant() in ('manager', 'direction'), false) is not true then
    raise exception 'RM-11 : le pilotage est réservé aux rôles manager et direction'
      using errcode = '42501';
  end if;

  with vis as (
    select v.*, kpi.jour(v.debut_at) jour from public.visites v
    where kpi.jour(v.debut_at) between debut and j
  ),
  ges as (
    select g.* from public.visite_gestes g join vis on vis.id = g.visite_id
  ),
  dern as (
    select showroom_id, max(kpi.jour(debut_at)) d from public.visites group by showroom_id
  ),
  act as (
    select s.*, dern.d, (dern.d is not null and j - dern.d <= 30) couvert
    from public.showrooms s left join dern on dern.showroom_id = s.id
    where s.actif
  ),
  sem as (
    select (lundi - 7 * n)::date debut_sem, (lundi - 7 * n + 6)::date fin_sem
    from generate_series(0, 11) n
  )
  select jsonb_build_object(
    'precedent', case when p_jours is null then null else (
      select jsonb_build_object(
        'visites_totales', count(*),
        'visites_conformes', count(*) filter (where v.conforme),
        'demonstrations', coalesce(sum((g3.payload->>'demos')::int) filter (where g3.realise), 0),
        'verbatims', (select count(*) from public.verbatims vb where kpi.jour(vb.created_at) between p_debut and p_fin))
      from public.visites v
      left join public.visite_gestes g3 on g3.visite_id = v.id and g3.geste = 3
      where kpi.jour(v.debut_at) between p_debut and p_fin) end,

    'semaines', (select coalesce(jsonb_agg(jsonb_build_object(
        'debut', sem.debut_sem,
        'visites', (select count(*) from public.visites v where kpi.jour(v.debut_at) between sem.debut_sem and sem.fin_sem),
        'conformes', (select count(*) from public.visites v where v.conforme and kpi.jour(v.debut_at) between sem.debut_sem and sem.fin_sem),
        'demos', (select coalesce(sum((g.payload->>'demos')::int), 0) from public.visites v
                  join public.visite_gestes g on g.visite_id = v.id and g.geste = 3 and g.realise
                  where kpi.jour(v.debut_at) between sem.debut_sem and sem.fin_sem),
        'verbatims', (select count(*) from public.verbatims vb where kpi.jour(vb.created_at) between sem.debut_sem and sem.fin_sem),
        -- couverture RM-06 au dernier jour de la semaine (aujourd'hui pour la semaine en cours)
        'couverts', (select count(*) from public.showrooms s where s.actif and exists (
            select 1 from public.visites v where v.showroom_id = s.id
              and kpi.jour(v.debut_at) between least(sem.fin_sem, j) - 30 and least(sem.fin_sem, j))),
        'sites', (select count(*) from public.showrooms s where s.actif))
      order by sem.debut_sem), '[]') from sem),

    'qualite', jsonb_build_object(
      'duree_mediane_s', (select percentile_cont(0.5) within group (order by duree_s) from vis),
      'gestes', (select coalesce(jsonb_agg(jsonb_build_object('geste', x.n, 'realises', x.nr, 'total', x.nt) order by x.n), '[]')
                 from (select geste n, count(*) filter (where realise) nr, count(*) nt from ges group by geste) x),
      'motifs', (select coalesce(jsonb_agg(jsonb_build_object('geste', geste, 'motif', motif_echec, 'n', c) order by c desc, geste), '[]')
                 from (select geste, motif_echec, count(*) c from ges where not realise and motif_echec is not null
                       group by 1, 2 order by c desc, geste limit 6) x),
      'contacts_par_pdv', (select round(count(c.*)::numeric / nullif(count(distinct a.id), 0), 1)
                           from act a left join public.contacts c on c.showroom_id = a.id and c.actif
                           where a.couvert),
      'pdv_animes', (select count(*) from act where couvert),
      'verbatims_30j', (select count(*) from public.verbatims vb where kpi.jour(vb.created_at) between j - 30 and j)),

    'equipe', (select coalesce(jsonb_agg(x order by (x->>'visites')::int desc, x->>'agence', x->>'nom'), '[]') from (
        select jsonb_build_object(
          'user_id', p.user_id, 'nom', p.nom, 'agence', p.agence,
          'visites', count(vis.id),
          'conformes', count(vis.id) filter (where vis.conforme),
          'presents', count(vis.id) filter (where vis.presence_statut = 'present'),
          'sites', count(distinct vis.showroom_id),
          'demos', coalesce(sum((g3.payload->>'demos')::int) filter (where g3.realise), 0),
          'derniere', (select max(v2.debut_at) from public.visites v2 where v2.user_id = p.user_id)) x
        from public.profils p
        left join vis on vis.user_id = p.user_id
        left join public.visite_gestes g3 on g3.visite_id = vis.id and g3.geste = 3
        where p.actif and p.role in ('commercial', 'animateur')
        group by p.user_id, p.nom, p.agence) e),

    'financeurs', (select coalesce(jsonb_agg(jsonb_build_object('cle', f, 'sites', n, 'couverts', c) order by n desc), '[]')
                   from (select financeur::text f, count(*) n, count(*) filter (where couvert) c from act group by 1) x),

    'activite_ville', (select coalesce(jsonb_agg(jsonb_build_object('cle', ville, 'visites', n, 'conformes', c) order by n desc, ville), '[]')
                       from (select s.ville::text ville, count(*) n, count(*) filter (where vis.conforme) c
                             from vis join public.showrooms s on s.id = vis.showroom_id group by 1) x),

    'verbatims_recents', (select coalesce(jsonb_agg(x order by x->>'created_at' desc), '[]') from (
        select jsonb_build_object('contenu', vb.contenu, 'attentes', to_jsonb(vb.attentes), 'created_at', vb.created_at,
          'showroom_id', s.id, 'ville', s.ville,
          'lieu', s.marque || coalesce(' — ' || nullif(nullif(s.zone, '—'), ''), ' — ' || s.point_de_vente, '')) x
        from public.verbatims vb join public.showrooms s on s.id = vb.showroom_id
        where kpi.jour(vb.created_at) between debut and j
        order by vb.created_at desc limit 8) y),

    'top_pdv', (select coalesce(jsonb_agg(x order by (x->>'visites')::int desc), '[]') from (
        select jsonb_build_object('showroom_id', s.id, 'ville', s.ville, 'visites', count(*),
          'nom', s.marque || coalesce(' — ' || nullif(nullif(s.zone, '—'), ''), ' — ' || s.point_de_vente, '')) x
        from vis join public.showrooms s on s.id = vis.showroom_id
        group by s.id order by count(*) desc, s.marque limit 5) y),

    'jamais_visites', (select count(*) from act where d is null)
  ) into resultat;
  return resultat;
end $$;

revoke all on function public.cockpit(int) from public, anon;
grant execute on function public.cockpit(int) to authenticated;
