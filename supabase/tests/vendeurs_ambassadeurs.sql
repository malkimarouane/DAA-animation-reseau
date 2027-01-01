\set ON_ERROR_STOP 1
-- Vendeurs ambassadeurs. À lancer après lot1_regles.sql (A commercial, M manager).
-- Chaque contrôle est une assertion : le script s'arrête à la première erreur.
reset role;
create or replace function public.t_sims(j uuid, jours int[], pdf boolean default false) returns jsonb language sql as $$
  select simu_usage(j, jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'faite_at', now() - make_interval(days => d), 'pdf_at', case when pdf then now() - make_interval(days => d) end)))
  from unnest(jours) d $$;
create or replace function public.t_statut(n text) returns text language sql security definer as $$
  select statut || ' ' || simulations || ' ' || jours || ' ' || pdf from kpi.classement_vendeurs() where nom = n $$;
grant execute on function public.t_sims(uuid, int[], boolean), public.t_statut(text) to anon, authenticated;
select id as s1 from showrooms where code = 'CAS-010' \gset
select id as s2 from showrooms where code = 'CAS-011' \gset
select set_config('t.s1', :'s1', false), set_config('t.s2', :'s2', false);

set role authenticated;
set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
do $$ begin
  perform inviter_vendeur('a0000000-0000-4000-8000-000000000001', current_setting('t.s1')::uuid, 'Yassine  Berrada', now() - interval '20 days');
  perform inviter_vendeur('a0000000-0000-4000-8000-000000000002', current_setting('t.s1')::uuid, 'Nadia Fassi', now() - interval '20 days');
  perform inviter_vendeur('a0000000-0000-4000-8000-000000000003', current_setting('t.s1')::uuid, 'Omar Silencieux', now() - interval '20 days');
  perform inviter_vendeur('a0000000-0000-4000-8000-000000000004', current_setting('t.s1')::uuid, 'Rime Récente', now() - interval '6 days');
  perform inviter_vendeur('a0000000-0000-4000-8000-000000000005', current_setting('t.s1')::uuid, 'Ali Concentré', now() - interval '20 days');
  -- deuxième QR, même personne : pas de doublon
  perform inviter_vendeur('a0000000-0000-4000-8000-000000000011', current_setting('t.s1')::uuid, 'yassine berrada', now());
  begin perform vendeurs_classement(); raise exception 'ECHEC : classement lisible par un commercial'; exception when insufficient_privilege then null; end;
end $$;

reset role; set role anon; set request.jwt.claim.sub = '';
do $$
declare r jsonb; i uuid := gen_random_uuid();
begin
  -- le jour de la visite (J-20) ne compte pas ; 5 simulations sur 4 jours
  perform t_sims('a0000000-0000-4000-8000-000000000001', array[20,20,20,10,9,4,4,1]);
  perform t_sims('a0000000-0000-4000-8000-000000000002', array[10,8,5,2], true);
  perform t_sims('a0000000-0000-4000-8000-000000000004', array[5,4,3,2,1]);
  perform t_sims('a0000000-0000-4000-8000-000000000005', array[3,3,3,2,2,2]);
  assert t_statut('Yassine Berrada') = 'ambassadeur 5 4 0', t_statut('Yassine Berrada');
  assert t_statut('Nadia Fassi') = 'encourager 4 4 4', t_statut('Nadia Fassi');
  assert t_statut('Omar Silencieux') = 'silencieux 0 0 0', t_statut('Omar Silencieux');
  assert t_statut('Rime Récente') = 'encourager 5 5 0', 'pas encore deux semaines : ' || t_statut('Rime Récente');
  assert t_statut('Ali Concentré') = 'encourager 6 2 0', '2 jours seulement : ' || t_statut('Ali Concentré');
  -- renvoi de la même simulation, puis ajout du PDF : une seule ligne ; hors période : ignorée
  perform simu_usage('a0000000-0000-4000-8000-000000000003', jsonb_build_array(jsonb_build_object('id', i, 'faite_at', now() - interval '1 day')));
  perform simu_usage('a0000000-0000-4000-8000-000000000003', jsonb_build_array(jsonb_build_object('id', i, 'faite_at', now() - interval '1 day', 'pdf_at', now())));
  perform t_sims('a0000000-0000-4000-8000-000000000003', array[40, 90]);
  assert t_statut('Omar Silencieux') = 'encourager 1 1 1', t_statut('Omar Silencieux');
  assert simu_usage(gen_random_uuid(), '[]')->>'statut' = 'inconnu';
  -- profil : nom connu, téléphone à compléter, puis complété
  assert simu_profil('a0000000-0000-4000-8000-000000000002')->>'telephone' is null;
  perform simu_inscrire('a0000000-0000-4000-8000-000000000002', 'Nadia Fassi', current_setting('t.s1')::uuid, '+212612345678');
  assert simu_profil('a0000000-0000-4000-8000-000000000002')->>'telephone' = '+212612345678';
  -- iPhone réinstallé : nouveau jeton, même téléphone → même personne ; le nom connu n'est pas divulgué
  perform simu_inscrire('b0000000-0000-4000-8000-000000000001', 'Quelqu''un', current_setting('t.s1')::uuid, '+212612345678');
  assert simu_profil('b0000000-0000-4000-8000-000000000001')->>'nom' = 'Quelqu''un';
  perform t_sims('b0000000-0000-4000-8000-000000000001', array[1]);
  assert t_statut('Nadia Fassi') = 'ambassadeur 5 5 4', t_statut('Nadia Fassi');
  -- affichette, sans visite
  perform simu_inscrire('b0000000-0000-4000-8000-000000000002', 'Karim Affiche', current_setting('t.s2')::uuid, '+212699887766');
  perform t_sims('b0000000-0000-4000-8000-000000000002', array[0]);
  assert t_statut('Karim Affiche') = 'encourager 1 1 0', t_statut('Karim Affiche');
  begin perform simu_inscrire(gen_random_uuid(), 'X Y', current_setting('t.s2')::uuid, '0612'); raise exception 'ECHEC : téléphone invalide accepté'; exception when invalid_parameter_value then null; end;
  begin perform 1 from vendeurs; raise exception 'ECHEC : table lisible sans connexion'; exception when insufficient_privilege then null; end;
  begin perform vendeurs_terrain(); raise exception 'ECHEC : liste terrain ouverte'; exception when insufficient_privilege then null; end;
end $$;

-- inscrit par l'affichette, puis QR personnel : les deux fiches n'en font qu'une
reset role; set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select inviter_vendeur('a0000000-0000-4000-8000-000000000006', :'s2', 'K. Affiche', now());
reset role; set role anon; set request.jwt.claim.sub = '';
select simu_inscrire('a0000000-0000-4000-8000-000000000006', 'Karim Affiche', :'s2', '+212699887766');
-- QR scanné avant la synchronisation du commercial
select simu_inscrire('a0000000-0000-4000-8000-000000000007', 'Hind Rapide', :'s2', '+212611111111');
reset role; set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select inviter_vendeur('a0000000-0000-4000-8000-000000000007', :'s2', 'Hind R.', now());
do $$ begin
  assert (select count(*) from jsonb_array_elements(vendeurs_terrain())) = 7, 'nombre de vendeurs';
  assert not (vendeurs_terrain()->0 ? 'telephone'), 'téléphone visible du terrain';
end $$;
-- un passage consigné au point de vente exclut les simulations de ce jour
reset role;
insert into visites (id, showroom_id, user_id, debut_at, fin_at, conforme)
values (gen_random_uuid(), :'s1', '11111111-1111-4111-8111-111111111111', now() - interval '4 days', now() - interval '4 days', false);
do $$ begin
  assert t_statut('Yassine Berrada') = 'encourager 3 3 0', t_statut('Yassine Berrada');
  assert (select origine from vendeurs where nom = 'Hind Rapide') = 'visite';
end $$;
set role authenticated; set request.jwt.claim.sub = '33333333-3333-4333-8333-333333333333';
select jsonb_pretty(vendeurs_classement()->'reglages'), jsonb_pretty(vendeurs_classement()->'vendeurs'->0);
reset role;
drop function t_sims(uuid, int[], boolean); drop function t_statut(text);
\echo 'vendeurs_ambassadeurs : OK'
