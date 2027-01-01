// Comptage anonyme : « une simulation » ou « un PDF partagé », et l'heure. Rien d'autre ne
// part du téléphone : ni vendeur, ni appareil, ni client, ni montant. Écrit d'abord sur
// le téléphone, envoyé quand le réseau est là. Un échec ne gêne jamais le simulateur.
import { estNouvelleSimulation, type SimulationEnCours } from '../src/domain/compteur';
import { jourCasablanca } from '../src/domain/pilotage';
import type { ParametresSimulation } from '../src/domain/simulateur';
import { estLienDeSimulation, origineDiffusee } from '../src/domain/simulateur-vendeur';

const URL_API = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const CLE_API = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
const K = { file: 'daa-simu-compteur', enCours: 'daa-simu-en-cours' };

interface Evenement { id: string; type: 'simulation' | 'pdf'; fait_at: string }

/** Ni les essais (local, aperçus de Vercel), ni le client qui ouvre un lien reçu. */
const ACTIF = !!URL_API && !!CLE_API && origineDiffusee(window.location.origin) === window.location.origin
  && !estLienDeSimulation(window.location.search);

const lire = <T,>(cle: string): T | null => { try { return JSON.parse(localStorage.getItem(cle) ?? 'null') as T | null; } catch { return null; } };
const ecrire = (cle: string, v: unknown) => { try { localStorage.setItem(cle, JSON.stringify(v)); } catch { /* mémoire pleine */ } };
const lireFile = () => lire<Evenement[]>(K.file) ?? [];

let envoi = false;
async function envoyer() {
  if (!ACTIF || envoi || !navigator.onLine) return;
  envoi = true;
  try {
    for (let lot = lireFile().slice(0, 100); lot.length; lot = lireFile().slice(0, 100)) {
      const r = await fetch(`${URL_API}/rest/v1/rpc/simu_compter`, {
        method: 'POST', headers: { apikey: CLE_API!, 'Content-Type': 'application/json' }, body: JSON.stringify({ p: lot }), keepalive: true,
      });
      if (!r.ok) return; // réessayé à la prochaine ouverture
      const envoyes = new Set(lot.map((e) => e.id));
      ecrire(K.file, lireFile().filter((e) => !envoyes.has(e.id)));
    }
  } catch { /* réseau coupé : réessayé plus tard */ } finally { envoi = false; }
}

/** Compte la simulation affichée si elle est nouvelle ; `pdf` : le document vient d'être partagé. */
export function compter(p: ParametresSimulation, pdf = false) {
  if (!ACTIF) return;
  const t = new Date(), jour = jourCasablanca(t);
  const prec = lire<SimulationEnCours>(K.enCours);
  const nouvelle = estNouvelleSimulation(prec, p, t.getTime(), jour);
  ecrire(K.enCours, { prix: p.prix, segment: p.segment, jour, derniere: t.getTime(), pdf: pdf || (!nouvelle && !!prec?.pdf) } satisfies SimulationEnCours);
  const evenement = (type: Evenement['type']): Evenement => ({ id: crypto.randomUUID(), type, fait_at: t.toISOString() });
  const ajouts = [...(nouvelle ? [evenement('simulation')] : []), ...(pdf ? [evenement('pdf')] : [])];
  if (!ajouts.length) return;
  ecrire(K.file, [...lireFile(), ...ajouts].slice(-500));
  void envoyer();
}

if (ACTIF) {
  void envoyer();
  window.addEventListener('online', () => void envoyer());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void envoyer(); });
}
