// Compteur anonyme du simulateur des vendeurs : ce qu'est « une simulation »,
// et les totaux par jour et par mois lus par le cockpit Direction.
import type { CodeSegment } from './simulateur';

// ── Ce qui compte pour une simulation (côté téléphone) ──

/** Réglages stables pendant ce délai : le vendeur lit le résultat, il ne tape plus. */
export const DELAI_LECTURE_MS = 3000;
/** Sans activité pendant ce délai, un nouveau montant est un nouveau client. */
export const PAUSE_CLIENT_MS = 10 * 60000;

/** Simulation en cours, gardée sur le téléphone et jamais envoyée : elle porte le prix. */
export interface SimulationEnCours { prix: number; segment: CodeSegment; jour: string; derniere: number; pdf: boolean }

/**
 * Même client, même simulation : changer la durée, l'avance, ou corriger le prix dans
 * la foulée ne compte pas. Nouveau client : un autre jour, ou un autre prix ou profil
 * après dix minutes sans activité, ou après l'envoi du PDF au client précédent.
 */
export function estNouvelleSimulation(prec: SimulationEnCours | null, p: { prix: number; segment: CodeSegment }, maintenant: number, jour: string): boolean {
  return !prec || prec.jour !== jour
    || ((prec.prix !== p.prix || prec.segment !== p.segment) && (prec.pdf || maintenant - prec.derniere >= PAUSE_CLIENT_MS));
}

// ── Lecture (cockpit) ──

export interface Totaux { simulations: number; pdf: number }
/** Réponse de la RPC simu_compteurs : les jours sans activité sont absents. */
export interface Compteurs { aujourdhui: string; jours: ({ jour: string } & Totaux)[] }
export type Tranche = { cle: string } & Totaux;

const decaler = (jour: string, n: number) => new Date(Date.parse(`${jour}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

function additionner(l: Totaux[]): Totaux {
  return l.reduce((t, x) => ({ simulations: t.simulations + x.simulations, pdf: t.pdf + x.pdf }), { simulations: 0, pdf: 0 });
}

/** Total de la période du cockpit, bornes incluses comme les autres indicateurs ; null = depuis le début. */
export function totalPeriode(c: Compteurs, jours: number | null): Totaux {
  const debut = jours === null ? '' : decaler(c.aujourdhui, -jours);
  return additionner(c.jours.filter((x) => x.jour >= debut));
}

/** Les `n` derniers jours, du plus ancien à aujourd'hui, zéros compris. */
export function parJour(c: Compteurs, n = 30): Tranche[] {
  return Array.from({ length: n }, (_, i) => {
    const cle = decaler(c.aujourdhui, i - n + 1);
    return { cle, ...additionner(c.jours.filter((x) => x.jour === cle)) };
  });
}

/** Les `n` derniers mois (« 2027-01 »), du plus ancien au mois en cours, zéros compris. */
export function parMois(c: Compteurs, n = 12): Tranche[] {
  const [a, m] = c.aujourdhui.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => {
    const cle = new Date(Date.UTC(a, m - n + i, 1)).toISOString().slice(0, 7);
    return { cle, ...additionner(c.jours.filter((x) => x.jour.startsWith(cle))) };
  });
}
