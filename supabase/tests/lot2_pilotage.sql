-- Lot 2 — pilotage : RM-06, RM-07, RM-08, RM-11, recette du taux de couverture.
-- À jouer après lot1_regles.sql (utilisateurs A, B commerciaux et M manager).
\set ON_ERROR_STOP 0
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';

\echo '--- A : visite il y a 40 jours sur CAS-003, prochain passage annoncé à J+14 (donc échu depuis 26 j)'
select enregistrer_visite(jsonb_build_object('id','bbbbbbbb-0000-4000-8000-000000000001','showroom_id',(select id from showrooms where code='CAS-003'),
 'debut_at',now()-interval '40 days','fin_at',now()-interval '40 days'+interval '90 seconds',
 'gestes',jsonb_build_array(
  jsonb_build_object('geste',1,'realise',true,'payload',jsonb_build_object('contacts',jsonb_build_array(jsonb_build_object('nom','Karim Alaoui','fonction','Conseiller commercial')))),
  jsonb_build_object('geste',2,'realise',true,'payload',jsonb_build_object('supports',jsonb_build_object('carte',true,'fiche',false,'plv',false))),
  jsonb_build_object('geste',3,'realise',true,'payload',jsonb_build_object('demos',3,'modele','Clio')),
  jsonb_build_object('geste',4,'realise',true,'payload',jsonb_build_object('contenu','Délais trop longs','attentes',jsonb_build_array('Délais'))),
  jsonb_build_object('geste',5,'realise',true,'payload',jsonb_build_object('dans_jours',14,'date_cible',((now()-interval '26 days') at time zone 'Africa/Casablanca')::date)))));

\echo '--- A : visite aujourd''hui sur CAS-004, partielle'
select enregistrer_visite(jsonb_build_object('id','bbbbbbbb-0000-4000-8000-000000000002','showroom_id',(select id from showrooms where code='CAS-004'),
 'debut_at',now()-interval '5 minutes','fin_at',now()-interval '4 minutes',
 'gestes',jsonb_build_array(jsonb_build_object('geste',1,'realise',false,'motif_echec','x'),jsonb_build_object('geste',2,'realise',false,'motif_echec','x'),
  jsonb_build_object('geste',3,'realise',true,'payload',jsonb_build_object('demos',2,'modele','Duster')),
  jsonb_build_object('geste',4,'realise',true,'payload',jsonb_build_object('contenu','Simulateur svp','attentes',jsonb_build_array('Simulateur','Délais'))),
  jsonb_build_object('geste',5,'realise',false,'motif_echec','x'))));

\echo '--- RM-11 : un commercial n''accède pas au pilotage (attendu : erreur 42501)'
select pilotage(30);
select count(*) from export_visites('2000-01-01', '2100-01-01');
\echo '--- schéma kpi fermé à l''API (attendu : permission refusée)'
select * from kpi.kpi_couverture;

\echo '--- manager'
set request.jwt.claim.sub = '33333333-3333-4333-8333-333333333333';
\echo '--- RECETTE : couverture calculée = calcul manuel (attendu : t)'
with manuel as (
  select count(*) filter (where s.actif) sites,
         count(*) filter (where s.actif and exists (
           select 1 from visites v where v.showroom_id = s.id
             and (now() at time zone 'Africa/Casablanca')::date - (v.debut_at at time zone 'Africa/Casablanca')::date <= 30)) couverts
  from showrooms s)
select (p->'reseau'->>'sites')::int = m.sites and (p->'reseau'->>'couverts')::int = m.couverts as recette_ok,
       p->'reseau' reseau, m.sites, m.couverts
from pilotage(30) p, manuel m;

\echo '--- indicateurs 30 j : CAS-003 hors période (40 j), attendu : 3 totales (2 du lot 1 + CAS-004), 1 conforme, 4 démos, 2 verbatims'
select p->'visites_totales' tot, p->'visites_conformes' conf, p->'demonstrations' demos, p->'verbatims' verb, p->'attentes' attentes
from pilotage(30) p;
\echo '--- depuis le lancement : attendu 4 visites, 2 conformes, 7 démonstrations, 3 verbatims'
select p->'visites_totales' tot, p->'visites_conformes' conf, p->'demonstrations' demos, p->'verbatims' verb
from pilotage(null) p;

\echo '--- RM-07 / RM-08 : CAS-003 a les deux alertes ouvertes ; CAS-001, CAS-002, CAS-004 aucune'
select s.code, a.type from alertes a join showrooms s on s.id = a.showroom_id
where a.ouverte and s.code in ('CAS-001','CAS-002','CAS-003','CAS-004') order by 1, 2;
select count(*) filter (where type='sans_passage_30j') sans_passage,
       (select count(*) from showrooms where actif) - 3 attendu
from alertes where ouverte;

\echo '--- nouvelle visite sur CAS-003 : les deux alertes se referment'
set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select enregistrer_visite(jsonb_build_object('id','bbbbbbbb-0000-4000-8000-000000000003','showroom_id',(select id from showrooms where code='CAS-003'),
 'debut_at',now()-interval '2 minutes','fin_at',now()-interval '1 minute',
 'gestes',jsonb_build_array(jsonb_build_object('geste',1,'realise',false,'motif_echec','x'),jsonb_build_object('geste',2,'realise',false,'motif_echec','x'),
  jsonb_build_object('geste',3,'realise',false,'motif_echec','x'),jsonb_build_object('geste',4,'realise',false,'motif_echec','x'),
  jsonb_build_object('geste',5,'realise',false,'motif_echec','x'))));
set request.jwt.claim.sub = '33333333-3333-4333-8333-333333333333';
select s.code, a.type, a.ouverte, a.resolue_at is not null resolue from alertes a join showrooms s on s.id = a.showroom_id
where s.code = 'CAS-003' order by 2;

\echo '--- par ville / par groupe (extrait)'
select jsonb_path_query_first(p, '$.par_ville[0]') ville, jsonb_array_length(p->'alertes') alertes from pilotage(30) p;

\echo '--- export (manager)'
select to_char(debut_at at time zone 'Africa/Casablanca','DD/MM') d, ville, groupe, point_de_vente, conforme, contacts, demos, attentes, verbatim
from export_visites('2000-01-01', '2100-01-01');
reset role;

\echo '--- anon : refusé'
set role anon;
select pilotage(30);
reset role;
