-- ═════════════════════════════════════════════════════════════════════
-- Lot 1 — Droits d'accès à l'API (Data API)
-- Le projet Supabase est créé SANS « Grant API access to new tables
-- automatically » : aucune table n'est exposée tant qu'on ne l'accorde pas
-- ici. Les droits SQL ouvrent la porte, la RLS (migration lot1_protocole) décide
-- ensuite ligne par ligne. anon n'a accès à rien.
-- ═════════════════════════════════════════════════════════════════════

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from anon;

-- Lecture : tout compte connecté, filtrée par la RLS (RM-11)
grant select on groupes, showrooms, contacts, visites, visite_gestes,
                verbatims, alertes to authenticated;

-- Profils : le matricule sert de mot de passe, il n'est jamais relu
-- par l'API, même par un manager.
grant select (user_id, nom, agence, role, actif, created_at) on profils to authenticated;

-- Écriture terrain via enregistrer_visite() (security invoker) :
-- insertion seule, jamais de mise à jour ni de suppression (RM-10)
grant insert on visites, visite_gestes, verbatims, contacts to authenticated;

-- Référentiel : modifiable par animateur, manager, direction (RLS)
grant insert, update, delete on groupes, showrooms, contacts to authenticated;

-- Fonctions utilitaires appelées par la RLS et la RPC
revoke all on function public.role_courant() from public, anon;
grant execute on function public.role_courant() to authenticated;
grant execute on function public.derniers_passages() to authenticated;
grant execute on function public.enregistrer_visite(jsonb) to authenticated;

-- Administration (scripts/creer-compte.mjs, jamais dans le navigateur)
grant all on all tables in schema public to service_role;
