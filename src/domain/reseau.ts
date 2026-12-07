// Distance, présence et ancienneté des passages.

import type { Presence } from './types';

export const SEUIL_PRESENCE_M = 3000; // RM-05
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

/**
 * RM-05 : présence confirmée sous 3 000 m. Les coordonnées du téléphone
 * ne sortent jamais de cette fonction : seuls le booléen et la distance sont rendus.
 */
export function evaluerPresence(position: { lat: number; lng: number }, site: { lat: number; lng: number }): Presence {
  const d = distanceM(position.lat, position.lng, site.lat, site.lng);
  return { presence_geo: d < SEUIL_PRESENCE_M, distance_m: d };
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
