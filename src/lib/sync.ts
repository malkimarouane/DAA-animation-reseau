// Synchronisation — brief §4 :
// 2. une visite clôturée hors ligne est écrite en IndexedDB (pending) ;
// 3. la synchro part au retour du réseau et à chaque ouverture ;
// 5. une visite n'est jamais écrasée (RPC idempotente côté serveur).

import type { Contact, GestePayload, Showroom, VisiteLocale } from '../domain/types';
import { supabase, supabaseConfigure } from './supabase';
import {
  ecrireMeta, enregistrerVisiteLocale, fusionnerVisitesServeur, lireMeta,
  remplacerReferentiel, visitesEnAttente,
} from './stockage';

import { synchroniserVendeurs } from './vendeurs';

export type DerniersPassages = Record<string, string>;

/** Erreur réseau (on réessaiera) ou refus métier (on conserve et on signale). */
function estErreurReseau(message: string): boolean {
  return /fetch|network|timeout|Failed to|Load failed|ECONN/i.test(message);
}

let enCours: Promise<RapportSync> | null = null;

export interface RapportSync {
  envoyees: number;
  enAttente: number;
  erreurs: number;
  horsLigne: boolean;
}

/** Envoie la file d'attente puis rafraîchit le référentiel. Un seul passage à la fois. */
export function synchroniser(): Promise<RapportSync> {
  if (!enCours) enCours = executer().finally(() => { enCours = null; });
  return enCours;
}

async function executer(): Promise<RapportSync> {
  const file = await visitesEnAttente();
  if (!supabaseConfigure || !navigator.onLine) {
    if (!supabaseConfigure) await synchroniserVendeurs();
    return { envoyees: 0, enAttente: file.length, erreurs: 0, horsLigne: true };
  }
  let envoyees = 0;
  let erreurs = 0;
  let horsLigne = false;
  for (const v of file) {
    const { user_id: _u, sync_status: _s, erreur: _e, tentatives, ...p } = v;
    const { error } = await supabase.rpc('enregistrer_visite', { p });
    if (!error) {
      await enregistrerVisiteLocale({ ...v, sync_status: 'synced', erreur: undefined, tentatives: tentatives + 1 });
      envoyees++;
    } else if (estErreurReseau(error.message)) {
      horsLigne = true;
      break;
    } else {
      // refus métier : la visite reste sur le téléphone, signalée, jamais perdue
      await enregistrerVisiteLocale({ ...v, sync_status: 'erreur', erreur: error.message, tentatives: tentatives + 1 });
      erreurs++;
    }
  }
  if (!horsLigne) {
    try {
      await rafraichirReferentiel();
    } catch (e) {
      horsLigne = estErreurReseau(String(e));
    }
  }
  // QR personnels créés hors réseau et statuts des vendeurs : jamais bloquant pour les visites
  if (!horsLigne) await synchroniserVendeurs().catch(() => undefined);
  const reste = await visitesEnAttente();
  return { envoyees, enAttente: reste.length, erreurs, horsLigne };
}

interface LigneShowroom extends Omit<Showroom, 'groupe'> { groupes: { nom: string } | null }
interface LigneVisite {
  id: string; showroom_id: string; user_id: string; debut_at: string; fin_at: string;
  motif: VisiteLocale['motif']; conforme: boolean; presence_geo: boolean; distance_m: number | null;
  presence_statut: VisiteLocale['presence_statut']; presence_at: string | null; precision_m: number | null;
  visite_gestes: GestePayload[];
  verbatims: { contenu: string; attentes: string[] }[];
}

/** Brief §4.1 : référentiel complet (showrooms + contacts) en cache. */
export async function rafraichirReferentiel(): Promise<void> {
  const { data: sess } = await supabase.auth.getSession();
  const moi = sess.session?.user.id ?? '';
  const [s, c, d, v] = await Promise.all([
    supabase.from('showrooms').select('id, code, marque, zone, point_de_vente, adresse, ville, lat, lng, anime, financeur, actif, groupes(nom)').eq('actif', true),
    supabase.from('contacts').select('id, showroom_id, nom, fonction').eq('actif', true),
    supabase.rpc('derniers_passages'),
    // RM-11 : la RLS ne renvoie au terrain que ses visites ; manager et direction
    // lisent tout, on ne met donc en cache que les visites de l'utilisateur.
    supabase.from('visites')
      .select('id, showroom_id, user_id, debut_at, fin_at, motif, conforme, presence_geo, distance_m, presence_statut, presence_at, precision_m, visite_gestes(geste, realise, motif_echec, payload), verbatims(contenu, attentes)')
      .eq('user_id', moi)
      .gte('debut_at', new Date(Date.now() - 180 * 86400000).toISOString())
      .order('debut_at', { ascending: false }),
  ]);
  for (const r of [s, c, d, v]) if (r.error) throw new Error(r.error.message);

  const showrooms: Showroom[] = ((s.data ?? []) as unknown as LigneShowroom[]).map(({ groupes, ...x }) => ({
    ...x, lat: x.lat === null ? null : Number(x.lat), lng: x.lng === null ? null : Number(x.lng), groupe: groupes?.nom ?? null,
  }));
  await remplacerReferentiel(showrooms, (c.data ?? []) as Contact[]);

  const passages: DerniersPassages = {};
  for (const l of (d.data ?? []) as { showroom_id: string; derniere_visite: string }[]) passages[l.showroom_id] = l.derniere_visite;
  await ecrireMeta('derniers_passages', passages);

  const visites: VisiteLocale[] = ((v.data ?? []) as unknown as LigneVisite[]).map(({ visite_gestes, verbatims, ...x }) => ({
    ...x,
    gestes: [...visite_gestes]
      .sort((a, b) => a.geste - b.geste)
      .map((g) => (g.geste === 4 && g.realise && verbatims[0]
        ? { ...g, payload: { contenu: verbatims[0].contenu, attentes: verbatims[0].attentes } }
        : g)),
    sync_status: 'synced',
    tentatives: 0,
  }));
  await fusionnerVisitesServeur(visites);
  await ecrireMeta('sync_maj', new Date().toISOString());
}

export async function derniersPassagesServeur(): Promise<DerniersPassages> {
  return (await lireMeta<DerniersPassages>('derniers_passages')) ?? {};
}
