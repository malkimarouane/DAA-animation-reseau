-- ═════════════════════════════════════════════════════════════════════
-- Lot 1 — Durcissement après l'audit de sécurité Supabase (advisors)
-- ═════════════════════════════════════════════════════════════════════

-- 0011 : chemin de recherche figé pour la fonction de trigger RM-10
alter function public.interdire_modification() set search_path = '';

-- 0028/0029 : rls_auto_enable() est créée par Supabase (option « RLS
-- automatique ») et sert uniquement de trigger d'événement : personne n'a
-- à l'appeler par l'API.
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'rls_auto_enable') then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;

-- Restent signalées, et voulues :
--   role_courant()      : ne renvoie que le rôle de l'appelant (évite la récursion RLS)
--   derniers_passages() : date du dernier passage par showroom, sans auteur (§8.1)
