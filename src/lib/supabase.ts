import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
// Clé publishable (sb_publishable_…) ; l'ancienne clé anon reste acceptée.
const cle = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined;

export const supabaseConfigure = Boolean(url && cle);

export const supabase: SupabaseClient = createClient(url ?? 'http://localhost:54321', cle ?? 'cle-absente', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    storageKey: 'daa-session',
  },
});

/** Domaine technique : l'identifiant « agence » devient <agence>@<domaine>. */
export const DOMAINE_AUTH = (import.meta.env.VITE_AUTH_DOMAINE as string | undefined) ?? 'agences.animation-daa.ma';
