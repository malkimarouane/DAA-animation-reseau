\set ON_ERROR_STOP 0
insert into auth.users values ('11111111-1111-4111-8111-111111111111','a@x'),('22222222-2222-4222-8222-222222222222','b@x'),('33333333-3333-4333-8333-333333333333','m@x');
insert into profils values ('11111111-1111-4111-8111-111111111111','A','Agence A','M1','commercial'),('22222222-2222-4222-8222-222222222222','B','Agence B','M2','commercial'),('33333333-3333-4333-8333-333333333333','M','Siège','M3','manager');
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
\echo '--- visite conforme'
select enregistrer_visite(jsonb_build_object('id','aaaaaaaa-0000-4000-8000-000000000001','showroom_id',(select id from showrooms where code='CAS-001'),
 'debut_at','2026-12-07T09:00:00Z','fin_at','2026-12-07T09:01:45Z','presence_geo',true,'distance_m',420,'conforme',false,
 'gestes',jsonb_build_array(
  jsonb_build_object('geste',1,'realise',true,'payload',jsonb_build_object('contacts',jsonb_build_array(jsonb_build_object('nom','  yassine  BERRADA','fonction','Chef des ventes'),jsonb_build_object('nom','Nadia Fassi','fonction','Conseiller commercial')))),
  jsonb_build_object('geste',2,'realise',true,'payload',jsonb_build_object('supports',jsonb_build_object('carte',true,'fiche',false,'plv',true))),
  jsonb_build_object('geste',3,'realise',true,'payload',jsonb_build_object('demos',2,'modele','Tucson')),
  jsonb_build_object('geste',4,'realise',true,'payload',jsonb_build_object('contenu','Il nous faut un simulateur','attentes',jsonb_build_array('Simulateur','Délais'))),
  jsonb_build_object('geste',5,'realise',true,'payload',jsonb_build_object('dans_jours',30,'date_cible','2027-01-06')))));
\echo '--- renvoi identique (idempotence)'
select enregistrer_visite(jsonb_build_object('id','aaaaaaaa-0000-4000-8000-000000000001','showroom_id',(select id from showrooms where code='CAS-001'),'gestes','[]'::jsonb));
\echo '--- RM-01 : 4 gestes'
select enregistrer_visite(jsonb_build_object('id','aaaaaaaa-0000-4000-8000-000000000002','showroom_id',(select id from showrooms where code='CAS-002'),'debut_at','2026-12-07T09:00:00Z','fin_at','2026-12-07T09:01:00Z',
 'gestes',jsonb_build_array(jsonb_build_object('geste',1,'realise',false,'motif_echec','x'),jsonb_build_object('geste',2,'realise',false,'motif_echec','x'),jsonb_build_object('geste',3,'realise',false,'motif_echec','x'),jsonb_build_object('geste',4,'realise',false,'motif_echec','x'))));
\echo '--- RM-04 : geste 3 sans modèle'
select enregistrer_visite(jsonb_build_object('id','aaaaaaaa-0000-4000-8000-000000000003','showroom_id',(select id from showrooms where code='CAS-002'),'debut_at','2026-12-07T09:00:00Z','fin_at','2026-12-07T09:01:00Z',
 'gestes',jsonb_build_array(jsonb_build_object('geste',1,'realise',false,'motif_echec','x'),jsonb_build_object('geste',2,'realise',false,'motif_echec','x'),jsonb_build_object('geste',3,'realise',true,'payload',jsonb_build_object('demos',1)),jsonb_build_object('geste',4,'realise',false,'motif_echec','x'),jsonb_build_object('geste',5,'realise',false,'motif_echec','x'))));
\echo '--- partielle'
select enregistrer_visite(jsonb_build_object('id','aaaaaaaa-0000-4000-8000-000000000004','showroom_id',(select id from showrooms where code='CAS-002'),'debut_at','2026-12-07T10:00:00Z','fin_at','2026-12-07T10:01:00Z',
 'gestes',jsonb_build_array(jsonb_build_object('geste',1,'realise',false,'motif_echec','plateau inaccessible'),jsonb_build_object('geste',2,'realise',false,'motif_echec','x'),jsonb_build_object('geste',3,'realise',false,'motif_echec','x'),jsonb_build_object('geste',4,'realise',false,'motif_echec','x'),jsonb_build_object('geste',5,'realise',false,'motif_echec','x'))));
\echo '--- RM-10 : update refusé'
update visites set conforme = false;
select id, conforme, duree_s, presence_geo, distance_m from visites order by id;
\echo '--- RM-09 contacts C01 (Yassine fusionné, Nadia ajoutée)'
select nom, fonction from contacts where showroom_id=(select id from showrooms where code='CAS-001') order by nom;
select geste, payload from visite_gestes where visite_id='aaaaaaaa-0000-4000-8000-000000000001' and geste=4;
\echo '--- RM-11 : utilisateur B ne voit rien mais voit les derniers passages'
set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select count(*) visites_vues_par_B from visites;
select count(*) verbatims_vus_par_B from verbatims;
select count(*) passages from derniers_passages();
\echo '--- B ne peut pas insérer au nom de A'
insert into visites (id, showroom_id, user_id, debut_at, fin_at, conforme) values ('aaaaaaaa-0000-4000-8000-000000000009',(select id from showrooms where code='CAS-001'),'11111111-1111-4111-8111-111111111111',now(),now(),true);
\echo '--- commercial ne peut pas modifier un showroom'
update showrooms set marque='X' where code='CAS-001';
select marque from showrooms where code='CAS-001';
\echo '--- manager voit tout'
set request.jwt.claim.sub = '33333333-3333-4333-8333-333333333333';
select count(*) visites_vues_par_manager from visites;
reset role;
\echo '--- anon'
set role anon;
select count(*) from showrooms;
select derniers_passages();
