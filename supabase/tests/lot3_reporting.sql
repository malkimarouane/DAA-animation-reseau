-- Lot 3 — reporting mensuel (brief §9). À lancer après lot2_pilotage.sql.
\set ON_ERROR_STOP 0
reset role;
\echo '--- rapport du mois courant (toutes les visites de test)'
select kpi.generer_rapport(kpi.aujourdhui()) as lignes;
select lignes, left(csv, 1) = chr(65279) as bom, split_part(csv, E'\r\n', 1) as entete,
       array_length(string_to_array(rtrim(csv, E'\r\n'), E'\r\n'), 1) - 1 as lignes_csv
from kpi.rapports_mensuels;

\echo '--- même contenu que export_visites (nombre de lignes)'
set role authenticated;
set request.jwt.claim.sub = '33333333-3333-4333-8333-333333333333';
select (select count(*) from export_visites(date_trunc('month', current_date)::date, (date_trunc('month', current_date) + interval '1 month - 1 day')::date)) export,
       (select lignes from rapports_mensuels() limit 1) rapport;
select length(rapport_mensuel_csv(current_date)) > 100 as csv_lisible_direction;

\echo '--- commercial : refusé (RM-11)'
set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select * from rapports_mensuels();
select count(*) as destinataires_vus_par_commercial from destinataires_reporting;
reset role;

\echo '--- anon : refusé'
set role anon;
select * from rapports_mensuels();
reset role;

\echo '--- auto : ne fait rien hors du 1er du mois à partir de 6 h ; idempotent'
select kpi.rapport_mensuel_auto();
select count(*) as rapports from kpi.rapports_mensuels;

\echo '--- champ CSV'
select kpi.champ_csv('a;b') a, kpi.champ_csv('dit "oui"') b, kpi.champ_csv(E'ligne\nsuite') c, kpi.champ_csv(' x') d;

\echo '--- extrait du CSV'
select replace(csv, chr(65279), '') from kpi.rapports_mensuels;
