// Compteur anonyme du simulateur des vendeurs : ce qu'est « une simulation »,
// et les totaux par jour et par mois lus par le cockpit Direction.
import type { CodeSegment } from './simulateur';

// ── Ce qui compte pour une simulation (côté téléphone) ──

/** Réglages stables pendant ce délai : le vendeur lit le résultat, il ne tape plus. */
export const DELAI_LECTURE_MS = 3000;
/** Dernière simulation comptée, gardée sur le téléphone et jamais envoyée : elle porte les montants. */
export interface SimulationComptee { prix: number; avance: number; segment: CodeSegment; jour: string }

/**
 * Chaque nouveau résultat compte, avec ou sans PDF : autre prix, autre avance, autre profil,
 * ou autre jour. Toucher une durée ne compte pas : toutes les durées sont déjà affichées.
 */
export function estNouvelleSimulation(prec: SimulationComptee | null, p: Omit<SimulationComptee, 'jour'>, jour: string): boolean {
  return !prec || prec.jour !== jour || prec.prix !== p.prix || prec.avance !== p.avance || prec.segment !== p.segment;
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
