// Distance, présence et ancienneté des passages.

import type { MotifPresence, Presence } from './types';

export const SEUIL_PRESENCE_M = 100; // RM-05 révisée (8 déc. 2026) : 100 m
/** Au-delà de cette précision GPS, la mesure ne permet pas de trancher. */
export const PRECISION_MAX_M = 100;
/** Précision exigée pour proposer la position d'un point de vente sans coordonnées. */
export const PRECISION_PROPOSITION_M = 50;
export const SEUIL_COUVERTURE_J = 30; // RM-06

/** Distance orthodromique en mètres (haversine). */
export function distanceM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const r = Math.PI / 180;
  const dLat = (lat2 - lat1) * r;
  const dLng = (lng2 - lng1) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

export interface Mesure { lat: number; lng: number; precision_m: number; at: string }

/**
 * RM-05 révisée : présent à 100 m ou moins, avec une mesure précise à 100 m ou mieux.
 * La position du téléphone ne sort de cette fonction que pour un point de vente
 * sans coordonnées : elle est alors proposée comme position du site, à valider
 * par la direction (jamais rattachée au suivi du collaborateur).
 */
export function evaluerPresence(m: Mesure, site: { lat: number | null; lng: number | null }): Presence {
  const precision_m = Math.round(m.precision_m);
  const base = { precision_m, presence_at: m.at };
  if (site.lat === null || site.lng === null) {
    return {
      ...base, presence_geo: false, distance_m: null, statut: 'non_verifiable', motif: 'coordonnees_absentes',
      position_proposee: precision_m <= PRECISION_PROPOSITION_M
        ? { lat: Math.round(m.lat * 1e6) / 1e6, lng: Math.round(m.lng * 1e6) / 1e6, precision_m, at: m.at } : null,
    };
  }
  const d = distanceM(m.lat, m.lng, site.lat, site.lng);
  if (precision_m > PRECISION_MAX_M) {
    return { ...base, presence_geo: false, distance_m: d, statut: 'non_verifiable', motif: 'precision_insuffisante' };
  }
  const present = d <= SEUIL_PRESENCE_M;
  return { ...base, presence_geo: present, distance_m: d, statut: present ? 'present' : 'hors_perimetre', motif: null };
}

/** Contrôle impossible (position refusée ou indisponible) : enregistré comme non vérifiable. */
export function presenceImpossible(motif: Extract<MotifPresence, 'refus' | 'indisponible'>, at = new Date().toISOString()): Presence {
  return { presence_geo: false, distance_m: null, statut: 'non_verifiable', motif, precision_m: null, presence_at: at };
}

const fmtJour = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca', year: 'numeric', month: '2-digit', day: '2-digit' });

function jourCasablanca(d: Date): number {
  const [a, m, j] = fmtJour.format(d).split('-').map(Number);
  return Date.UTC(a, m - 1, j) / 86400000;
}

/** Nombre de jours calendaires écoulés depuis un passage (fuseau Africa/Casablanca). */
export function joursDepuis(passage: string | Date | null, maintenant = new Date()): number | null {
  if (!passage) return null;
  return jourCasablanca(maintenant) - jourCasablanca(new Date(passage));
}

/** RM-06 : couvert si le dernier passage date de 30 jours ou moins. */
export function estCouvert(passage: string | Date | null, maintenant = new Date()): boolean {
  const j = joursDepuis(passage, maintenant);
  return j !== null && j <= SEUIL_COUVERTURE_J;
}

export function memeJour(a: string | Date, b: string | Date): boolean {
  return jourCasablanca(new Date(a)) === jourCasablanca(new Date(b));
}
