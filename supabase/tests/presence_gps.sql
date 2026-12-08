\set ON_ERROR_STOP 0
-- Contrôle de présence GPS (100 m) et repli « position proposée ».
-- À lancer après lot1_regles.sql (utilisateurs A, B et manager M déjà créés).
reset role;
update showrooms set lat = null, lng = null where code in ('CAS-003', 'CAS-004');
update showrooms set lat = 33.61, lng = -7.53 where code = 'CAS-005';
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
\echo '--- visite présente (statut present, presence_geo dérivé)'
select enregistrer_visite(jsonb_build_object('id','e0e0e0e0-0000-4000-8000-000000000001','showroom_id',(select id from showrooms where code='CAS-005'),
 'debut_at','2026-12-08T09:00:00Z','fin_at','2026-12-08T09:02:00Z','presence_statut','present','distance_m',42,'precision_m',12,
 'presence_at','2026-12-08T09:00:20Z','presence_geo',false,
 'gestes',(select jsonb_agg(jsonb_build_object('geste',n,'realise',false,'motif_echec','x')) from generate_series(1,5) n)));
\echo '--- point de vente sans coordonnées : position proposée'
select enregistrer_visite(jsonb_build_object('id','e0e0e0e0-0000-4000-8000-000000000002','showroom_id',(select id from showrooms where code='CAS-003'),
 'debut_at','2026-12-08T10:00:00Z','fin_at','2026-12-08T10:02:00Z','presence_statut','non_verifiable','presence_motif','coordonnees_absentes',
 'precision_m',18,'presence_at','2026-12-08T10:00:10Z',
 'position_proposee',jsonb_build_object('lat',33.5951,'lng',-7.6187,'precision_m',18,'at','2026-12-08T10:00:10Z'),
 'gestes',(select jsonb_agg(jsonb_build_object('geste',n,'realise',false,'motif_echec','x')) from generate_series(1,5) n)));
\echo '--- statut inconnu ramené à non_verifiable'
select enregistrer_visite(jsonb_build_object('id','e0e0e0e0-0000-4000-8000-000000000003','showroom_id',(select id from showrooms where code='CAS-004'),
 'debut_at','2026-12-08T11:00:00Z','fin_at','2026-12-08T11:02:00Z','presence_statut','triche',
 'gestes',(select jsonb_agg(jsonb_build_object('geste',n,'realise',false,'motif_echec','x')) from generate_series(1,5) n)));
select id, presence_statut, presence_geo, distance_m, precision_m, presence_motif from visites where id::text like 'e0e0e0e0%' order by id;
\echo '--- le commercial ne peut pas valider (42501 attendu)'
select valider_position((select id from positions_proposees limit 1), true);
\echo '--- le commercial ne lit pas le pilotage présence (42501 attendu)'
select pilotage_presence(30);
set request.jwt.claim.sub = '33333333-3333-4333-8333-333333333333';
\echo '--- manager : pilotage présence'
select jsonb_pretty(pilotage_presence(null) - 'a_valider') ;
select jsonb_array_length(pilotage_presence(null)->'a_valider') as a_valider;
\echo '--- manager : validation → toutes les marques du site reçoivent la position'
select valider_position((select id from positions_proposees limit 1), true);
\echo '--- double validation refusée'
select valider_position((select id from positions_proposees limit 1), true);
reset role;
select code, lat, lng, geo_source, geo_confiance from showrooms
 where cle_site(showrooms) = (select cle_site(s) from showrooms s where code='CAS-003') order by code;
select statut from positions_proposees;
