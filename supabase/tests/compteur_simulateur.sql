\set ON_ERROR_STOP 1
-- Compteur anonyme du simulateur. À lancer après lot1_regles.sql (A commercial, M manager).
-- Chaque contrôle est une assertion : le script s'arrête à la première erreur.
reset role; set role anon; set request.jwt.claim.sub = '';
do $$
declare i uuid := gen_random_uuid(); lot jsonb;
begin
  lot := jsonb_build_array(
    jsonb_build_object('id', i, 'type', 'simulation', 'fait_at', now()),
    jsonb_build_object('id', gen_random_uuid(), 'type', 'pdf', 'fait_at', now()),
    jsonb_build_object('id', gen_random_uuid(), 'type', 'simulation', 'fait_at', now() - interval '2 days'),
    jsonb_build_object('id', gen_random_uuid(), 'type', 'simulation', 'fait_at', now() + interval '3 days'),   -- ramenée à maintenant
    jsonb_build_object('id', gen_random_uuid(), 'type', 'simulation', 'fait_at', now() - interval '90 days'),  -- ignorée
    jsonb_build_object('id', gen_random_uuid(), 'type', 'autre', 'fait_at', now()),                            -- ignorée
    jsonb_build_object('type', 'pdf', 'fait_at', now()));                                                      -- ignorée
  perform public.simu_compter(lot);
  perform public.simu_compter(lot);  -- renvoi : ne compte pas double
  begin perform public.simu_compter('{}'); raise exception 'ECHEC : envoi invalide accepté'; exception when invalid_parameter_value then null; end;
  begin perform public.simu_compteurs(); raise exception 'ECHEC : lecture sans connexion'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.simu_compteur; raise exception 'ECHEC : table lisible'; exception when insufficient_privilege then null; end;
end $$;
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
do $$ begin
  begin perform public.simu_compteurs(); raise exception 'ECHEC : lecture par un commercial'; exception when insufficient_privilege then null; end;
end $$;
set request.jwt.claim.sub = '33333333-3333-4333-8333-333333333333';
do $$
declare r jsonb := public.simu_compteurs();
begin
  assert jsonb_array_length(r->'jours') = 2, r::text;
  assert (r->'jours'->0->>'simulations')::int = 1 and (r->'jours'->0->>'pdf')::int = 0, r::text;
  assert r->'jours'->1->>'jour' = r->>'aujourdhui', r::text;
  assert (r->'jours'->1->>'simulations')::int = 2 and (r->'jours'->1->>'pdf')::int = 1, r::text;
end $$;
reset role;
\echo 'compteur_simulateur : OK'
