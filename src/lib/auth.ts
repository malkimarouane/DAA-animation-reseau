// Authentification — Identifiant = agence, Mot de passe = matricule (CCP ou Animateur).
// Session persistante 30 jours (brief §3), utilisable hors connexion.

import type { Profil } from '../domain/types';
import { DOMAINE_AUTH, supabase, supabaseConfigure } from './supabase';
import { effacerTout } from './stockage';

const DUREE_SESSION_MS = 30 * 86400000;
const CLE_DEBUT = 'daa-session-debut';
const CLE_PROFIL = 'daa-profil';

/** « Maârif 2 » → « maarif-2@domaine » (trois comptes par agence, numérotés 1 à 3) */
export function emailDepuisIdentifiant(identifiant: string, domaine = DOMAINE_AUTH): string {
  const slug = identifiant
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug}@${domaine}`;
}

export interface Session {
  user_id: string;
  profil: Profil;
}

export function sessionLocale(maintenant = Date.now()): Session | null {
  try {
    const debut = Number(localStorage.getItem(CLE_DEBUT));
    const profil = JSON.parse(localStorage.getItem(CLE_PROFIL) ?? 'null') as Profil | null;
    if (!debut || !profil || maintenant - debut > DUREE_SESSION_MS) return null;
    return { user_id: profil.user_id, profil };
  } catch {
    return null;
  }
}

function ouvrirSession(profil: Profil): Session {
  localStorage.setItem(CLE_DEBUT, String(Date.now()));
  localStorage.setItem(CLE_PROFIL, JSON.stringify(profil));
  return { user_id: profil.user_id, profil };
}

export async function connexion(identifiant: string, matricule: string): Promise<Session> {
  if (!supabaseConfigure) {
    // Mode démonstration : aucun serveur, aucun contrôle — tout reste sur le téléphone
    return ouvrirSession({ user_id: '00000000-0000-4000-8000-000000000000', nom: 'Démonstration', agence: identifiant.trim(), role: 'commercial' });
  }
  const { data, error } = await supabase.auth.signInWithPassword({
    email: emailDepuisIdentifiant(identifiant),
    password: matricule.trim(),
  });
  if (error || !data.user) {
    if (error && /fetch|network/i.test(error.message)) {
      throw new Error('Connexion impossible sans réseau. La première connexion doit se faire en ligne.');
    }
    throw new Error('Identifiant ou matricule incorrect.');
  }
  const { data: p, error: e2 } = await supabase
    .from('profils').select('user_id, nom, agence, role, agences(ville)').eq('user_id', data.user.id).single();
  if (e2 || !p) {
    await supabase.auth.signOut();
    throw new Error("Compte sans profil. Contactez l'Animation Auto.");
  }
  const { agences, ...profil } = p as unknown as Profil & { agences: { ville: string } | null };
  return ouvrirSession({ ...profil, ville: agences?.ville ?? null });
}

export async function deconnexion(): Promise<void> {
  localStorage.removeItem(CLE_DEBUT);
  localStorage.removeItem(CLE_PROFIL);
  await effacerTout();
  await supabase.auth.signOut().catch(() => undefined);
}
