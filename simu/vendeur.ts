// Identité du vendeur et comptage de l'usage. Tout est d'abord écrit sur le téléphone,
// puis envoyé quand le réseau est là. Rien du client ne part : ni prix, ni avance, ni profil.
import { useCallback, useEffect, useRef, useState } from 'react';
import { jourCasablanca } from '../src/domain/pilotage';
import type { ParametresSimulation } from '../src/domain/simulateur';
import { estLienDeSimulation } from '../src/domain/simulateur-vendeur';
import { lireJeton, suivreClient, type SuiviClient } from '../src/domain/vendeurs';
import { appareil } from './installation';

const URL_API = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const CLE_API = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export interface Identite { jeton: string; nom: string; telephone: string; showroom_id: string; lieu: string; envoyee: boolean }
export interface ShowroomPublic { id: string; ville: string; nom: string }
interface Usage { id: string; faite_at: string; pdf_at: string | null }
/** Nom et point de vente déjà connus grâce au QR personnel : il ne manque que le téléphone. */
export interface Invitation { nom: string; showroom_id: string; lieu: string }

class Refus extends Error {}

async function rpc<T>(nom: string, corps: unknown): Promise<T> {
  if (!URL_API || !CLE_API) throw new Error('Serveur non configuré');
  const r = await fetch(`${URL_API}/rest/v1/rpc/${nom}`, {
    method: 'POST', headers: { apikey: CLE_API, 'Content-Type': 'application/json' }, body: JSON.stringify(corps), signal: AbortSignal.timeout(8000),
  });
  if (r.status === 400) throw new Refus('Informations refusées');
  if (!r.ok) throw new Error(`Serveur indisponible (${r.status})`);
  return await r.json() as T;
}

const lire = <T,>(cle: string): T | null => { try { return JSON.parse(localStorage.getItem(cle) ?? 'null') as T | null; } catch { return null; } };
const ecrire = (cle: string, v: unknown) => localStorage.setItem(cle, JSON.stringify(v));
const K = { identite: 'daa-simu-vendeur', jeton: 'daa-simu-jeton', file: 'daa-simu-usage', suivi: 'daa-simu-client', hors: 'daa-simu-non-vendeur' };
const lireFile = () => lire<Usage[]>(K.file) ?? [];

/**
 * Sur iPhone, l'application de l'écran d'accueil ne partage pas la mémoire de Safari :
 * elle retient en revanche l'adresse de la page. Le jeton y reste donc jusqu'à
 * l'installation. Ailleurs, on l'enlève : un lien recopié n'emporte pas l'identité.
 */
function adresse(jeton: string | null) {
  const garder = appareil === 'iphone' ? jeton : null;
  window.history.replaceState(null, '', window.location.pathname + (garder ? `?v=${garder}` : ''));
}

let envoi: Promise<void> | null = null;
/** Envoie l'inscription en attente puis les simulations. Un seul passage à la fois. */
function synchroniser(): Promise<void> {
  envoi ??= (async () => {
    const i = lire<Identite>(K.identite);
    if (!i || !navigator.onLine) return;
    if (!i.envoyee) {
      await rpc('simu_inscrire', { p_jeton: i.jeton, p_nom: i.nom, p_showroom: i.showroom_id, p_telephone: i.telephone });
      if (lire<Identite>(K.identite)?.jeton !== i.jeton) return;
      ecrire(K.identite, { ...i, envoyee: true });
    }
    const lot = lireFile().slice(0, 100);
    if (!lot.length) return;
    const r = await rpc<{ statut: string }>('simu_usage', { p_jeton: i.jeton, p: lot });
    if (r.statut === 'inconnu') { ecrire(K.identite, { ...i, envoyee: false }); return; } // réinscrit au prochain passage
    // une ligne complétée pendant l'envoi (PDF) repart au passage suivant
    ecrire(K.file, lireFile().filter((u) => !lot.some((l) => l.id === u.id && l.pdf_at === u.pdf_at)));
  })().catch(() => undefined).finally(() => { envoi = null; });
  return envoi;
}

type Etape =
  | { nom: 'libre' }                                       // simulateur utilisable (identifié, client, ou serveur absent)
  | { nom: 'chargement' }
  | { nom: 'formulaire'; showrooms: ShowroomPublic[]; invitation: Invitation | null };

export function useVendeur() {
  const recuParLien = useRef(estLienDeSimulation(window.location.search)).current;
  const [identite, setIdentite] = useState<Identite | null>(() => lire<Identite>(K.identite));
  const [horsVendeur, setHorsVendeur] = useState(() => localStorage.getItem(K.hors) === '1');
  const [etape, setEtape] = useState<Etape>({ nom: recuParLien || (identite && !lireJeton(window.location.search)) ? 'libre' : 'chargement' });
  const etapeRef = useRef(etape);
  etapeRef.current = etape;

  /** Ouvre le formulaire si le serveur répond ; sinon le simulateur reste utilisable. */
  const ouvrirFormulaire = useCallback(async (invitation: Invitation | null = null) => {
    try {
      const showrooms = await rpc<ShowroomPublic[]>('simu_showrooms', {});
      setEtape({ nom: 'formulaire', showrooms, invitation });
    } catch { setEtape({ nom: 'libre' }); }
  }, []);

  const demarrer = useCallback(async () => {
    if (recuParLien) return;
    const connue = lire<Identite>(K.identite);
    const jeton = lireJeton(window.location.search) ?? lire<string>(K.jeton);
    if (connue && (!jeton || jeton === connue.jeton)) { adresse(connue.jeton); setEtape({ nom: 'libre' }); await synchroniser(); return; }
    if (connue && jeton) {
      // déjà inscrit par l'affichette, puis QR personnel scanné : même personne, on rattache le nouveau jeton
      const i = { ...connue, jeton, envoyee: false };
      ecrire(K.identite, i); localStorage.removeItem(K.jeton); adresse(jeton); setIdentite(i); setEtape({ nom: 'libre' });
      await synchroniser();
      return;
    }
    if (jeton) {
      ecrire(K.jeton, jeton); adresse(jeton); localStorage.removeItem(K.hors); setHorsVendeur(false);
      try {
        const p = await rpc<{ nom: string; telephone: string | null; showroom_id: string; lieu: string } | null>('simu_profil', { p_jeton: jeton });
        if (p?.telephone) {
          const i: Identite = { jeton, nom: p.nom, telephone: p.telephone, showroom_id: p.showroom_id, lieu: p.lieu, envoyee: true };
          ecrire(K.identite, i); localStorage.removeItem(K.jeton); setIdentite(i); setEtape({ nom: 'libre' });
          await synchroniser();
          return;
        }
        await ouvrirFormulaire(p); // invitation sans téléphone, ou pas encore arrivée sur le serveur
      } catch { setEtape({ nom: 'libre' }); }
      return;
    }
    if (localStorage.getItem(K.hors) === '1') { setEtape({ nom: 'libre' }); return; }
    await ouvrirFormulaire();
  }, [recuParLien, ouvrirFormulaire]);

  useEffect(() => {
    void demarrer();
    const reprise = () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return;
      if (lire(K.identite)) void synchroniser();
      else if (etapeRef.current.nom === 'libre') void demarrer(); // première ouverture sans réseau : on redemande
    };
    window.addEventListener('online', reprise);
    document.addEventListener('visibilitychange', reprise);
    return () => { window.removeEventListener('online', reprise); document.removeEventListener('visibilitychange', reprise); };
  }, [demarrer]);

  const inscrire = async (v: { nom: string; telephone: string; showroom_id: string; lieu: string }) => {
    const jeton = lire<string>(K.jeton) ?? crypto.randomUUID();
    const i: Identite = { jeton, ...v, nom: v.nom.trim().replace(/\s+/g, ' '), envoyee: false };
    try {
      await rpc('simu_inscrire', { p_jeton: jeton, p_nom: i.nom, p_showroom: i.showroom_id, p_telephone: i.telephone });
      i.envoyee = true;
    } catch (e) { if (e instanceof Refus) throw e; } // réseau coupé : envoyé plus tard
    ecrire(K.identite, i); localStorage.removeItem(K.jeton); localStorage.removeItem(K.hors);
    adresse(jeton); setHorsVendeur(false); setIdentite(i); setEtape({ nom: 'libre' });
    window.scrollTo(0, 0);
    void synchroniser();
  };

  const pasVendeur = () => {
    localStorage.setItem(K.hors, '1'); localStorage.removeItem(K.file); localStorage.removeItem(K.jeton);
    adresse(null); setHorsVendeur(true); setEtape({ nom: 'libre' });
  };

  /** Téléphone prêté ou transmis : le nouveau vendeur repart avec son propre jeton. */
  const changer = async () => {
    await synchroniser();
    for (const c of [K.identite, K.jeton, K.file, K.suivi, K.hors]) localStorage.removeItem(c);
    adresse(null); setIdentite(null); setHorsVendeur(false);
    await ouvrirFormulaire();
  };

  /** Compte la simulation affichée ; `pdf` : le document est parti vers le client. */
  const compter = useCallback((p: ParametresSimulation, pdf = false) => {
    if (recuParLien || localStorage.getItem(K.hors) === '1') return;
    const t = new Date();
    const { suivi, nouvelle } = suivreClient(lire<SuiviClient>(K.suivi), p, t, jourCasablanca(t), crypto.randomUUID());
    const pdfAt = pdf && !suivi.pdf ? t.toISOString() : null;
    ecrire(K.suivi, { ...suivi, pdf: suivi.pdf || pdf });
    if (!nouvelle && !pdfAt) return;
    const file = lireFile();
    const u = file.find((x) => x.id === suivi.id);
    if (u) u.pdf_at ??= pdfAt;
    // déjà envoyée : renvoyée avec son PDF, le serveur complète la même ligne
    else file.push({ id: suivi.id, faite_at: t.toISOString(), pdf_at: pdfAt });
    ecrire(K.file, file.slice(-500));
    void synchroniser();
  }, [recuParLien]);

  return { identite, etape, horsVendeur, recuParLien, inscrire, pasVendeur, changer, compter, sIdentifier: () => void ouvrirFormulaire() };
}

export type Vendeur = ReturnType<typeof useVendeur>;
