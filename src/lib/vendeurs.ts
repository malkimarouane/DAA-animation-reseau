// Vendeurs : classement pour la direction, statuts et QR personnels pour le terrain.
// Un QR créé hors réseau est gardé sur le téléphone et envoyé à la synchronisation.

import { useCallback, useEffect, useState } from 'react';
import { memeNom } from '../domain/protocole';
import { classementDemo, type Classement, type VendeurTerrain } from '../domain/vendeurs';
import { lireShowrooms } from './stockage';
import { supabase, supabaseConfigure } from './supabase';

const CLE_CLASSEMENT = 'daa-vendeurs-classement';
const CLE_TERRAIN = 'daa-vendeurs-terrain';
const CLE_ATTENTE = 'daa-vendeurs-attente';
const MAJ = 'daa-vendeurs-maj';

interface Invitation { jeton: string; showroom_id: string; nom: string; le: string }

const lire = <T,>(cle: string, defaut: T): T => { try { return (JSON.parse(localStorage.getItem(cle) ?? 'null') as T | null) ?? defaut; } catch { return defaut; } };
const ecrire = (cle: string, v: unknown) => { localStorage.setItem(cle, JSON.stringify(v)); window.dispatchEvent(new Event(MAJ)); };

/** null : fonction pas encore installée sur le serveur. */
export async function chargerClassement(): Promise<{ donnees: Classement; depuisCache: boolean } | null> {
  if (!supabaseConfigure) return { donnees: classementDemo(await lireShowrooms()), depuisCache: false };
  const { data, error } = await supabase.rpc('vendeurs_classement');
  if (!error && data) { ecrire(CLE_CLASSEMENT, data); return { donnees: data as Classement, depuisCache: false }; }
  if (error?.code === 'PGRST202') return null;
  const cache = lire<Classement | null>(CLE_CLASSEMENT, null);
  if (cache) return { donnees: cache, depuisCache: true };
  throw new Error(navigator.onLine ? `Classement indisponible : ${error?.message ?? 'réponse vide'}` : 'Classement indisponible hors connexion.');
}

/** Appelé par la synchronisation : envoie les QR créés hors réseau puis relit les statuts. */
export async function synchroniserVendeurs(): Promise<void> {
  if (!supabaseConfigure) {
    if (!localStorage.getItem(CLE_TERRAIN)) {
      ecrire(CLE_TERRAIN, classementDemo(await lireShowrooms()).vendeurs.map((v) => ({ id: v.id, showroom_id: v.showroom_id, nom: v.nom, statut: v.statut, simulations: v.simulations, ouvert: !!v.ouvert_at })));
    }
    return;
  }
  if (!navigator.onLine) return;
  for (const i of lire<Invitation[]>(CLE_ATTENTE, [])) {
    const { error } = await supabase.rpc('inviter_vendeur', { p_jeton: i.jeton, p_showroom: i.showroom_id, p_nom: i.nom, p_le: i.le });
    if (error) break; // réseau ou fonction absente : on garde, on réessaiera
    ecrire(CLE_ATTENTE, lire<Invitation[]>(CLE_ATTENTE, []).filter((x) => x.jeton !== i.jeton));
  }
  const { data, error } = await supabase.rpc('vendeurs_terrain');
  if (!error && data) ecrire(CLE_TERRAIN, data);
}

/** Vendeurs d'un point de vente, QR en attente d'envoi compris. */
export function useVendeurs(showroom_id: string): VendeurTerrain[] {
  const calculer = useCallback(() => {
    const connus = lire<VendeurTerrain[]>(CLE_TERRAIN, []).filter((v) => v.showroom_id === showroom_id);
    for (const i of lire<Invitation[]>(CLE_ATTENTE, [])) {
      if (i.showroom_id === showroom_id && !connus.some((v) => memeNom(v.nom, i.nom))) {
        connus.push({ id: i.jeton, showroom_id, nom: i.nom, statut: 'silencieux', simulations: 0, ouvert: false });
      }
    }
    return connus;
  }, [showroom_id]);
  const [vendeurs, setVendeurs] = useState(calculer);
  useEffect(() => {
    const f = () => setVendeurs(calculer());
    f();
    window.addEventListener(MAJ, f);
    return () => window.removeEventListener(MAJ, f);
  }, [calculer]);
  return vendeurs;
}

/** Crée le jeton du QR personnel, immédiatement utilisable, même sans réseau. */
export function inviterVendeur(showroom_id: string, nom: string): string {
  const jeton = crypto.randomUUID();
  ecrire(CLE_ATTENTE, [...lire<Invitation[]>(CLE_ATTENTE, []), { jeton, showroom_id, nom: nom.trim().replace(/\s+/g, ' '), le: new Date().toISOString() }]);
  void synchroniserVendeurs().catch(() => undefined);
  return jeton;
}
