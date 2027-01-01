// Vendeurs ambassadeurs : l'usage réel du simulateur désigne l'ambassadeur.
// Le classement est calculé par le serveur (migration vendeurs_ambassadeurs, où se
// règlent les seuils) ; ici, ce qu'est « une simulation », le téléphone et les libellés.

import { urlSimu } from './simulateur-vendeur';
import type { CodeSegment } from './simulateur';

export type StatutVendeur = 'ambassadeur' | 'encourager' | 'silencieux';

export interface Reglages { periode_jours: number; seuil_simulations: number; jours_differents: number; delai_apres_visite: number }

export interface VendeurClasse {
  id: string; showroom_id: string; nom: string; telephone: string | null; lieu: string; ville: string;
  origine: 'visite' | 'affichette'; reference: string; ouvert_at: string | null;
  simulations: number; jours: number; pdf: number; derniere: string | null;
  /** Date à partir de laquelle l'usage sera jugé spontané ; null si c'est déjà prouvé. */
  confirmation: string | null;
  statut: StatutVendeur;
}
export interface Classement { calcule_at: string; reglages: Reglages; vendeurs: VendeurClasse[] }

/** Ce que voit le terrain avant un passage : ni téléphone, ni détail. */
export interface VendeurTerrain { id: string; showroom_id: string; nom: string; statut: StatutVendeur; simulations: number; ouvert: boolean }

export const STATUTS: Record<StatutVendeur, { libelle: string; pluriel: string; tag: string }> = {
  ambassadeur: { libelle: 'Ambassadeur', pluriel: 'Ambassadeurs', tag: 'tv' },
  encourager: { libelle: 'À encourager', pluriel: 'À encourager', tag: 'to' },
  silencieux: { libelle: 'Silencieux', pluriel: 'Silencieux', tag: 'tg' },
};

const jourFR = (j: string) => `${j.slice(8, 10)}/${j.slice(5, 7)}`;

/** Ce qui manque à un vendeur pour être ambassadeur, en une phrase. Vide s'il l'est. */
export function explication(v: VendeurClasse, r: Reglages): string {
  if (v.statut === 'ambassadeur') return '';
  if (!v.ouvert_at) return 'Invité, n’a pas encore ouvert le simulateur';
  if (v.statut === 'silencieux') return `Aucune simulation en ${r.periode_jours} jours`;
  const manque = r.seuil_simulations - v.simulations;
  if (manque > 0) return `Encore ${manque} simulation${manque > 1 ? 's' : ''} pour devenir ambassadeur`;
  if (v.jours < r.jours_differents) return `Seuil atteint, mais sur ${v.jours} jour${v.jours > 1 ? 's' : ''} seulement (${r.jours_differents} attendus)`;
  return v.confirmation ? `Seuil atteint, à confirmer à partir du ${jourFR(v.confirmation)}` : '';
}

// ── Téléphone marocain ──

/** « 06 12 34 56 78 », « +212 6… » ou « 00212 6… » → « +2126… » ; null si ce n'en est pas un. */
export function normaliserTelephone(saisie: string): string | null {
  const c = saisie.replace(/[^\d]/g, '').replace(/^00/, '').replace(/^212/, '').replace(/^0/, '');
  return /^[5-7]\d{8}$/.test(c) ? `+212${c}` : null;
}
export const afficherTelephone = (t: string) => `0${t.replace(/^\+212/, '')}`.replace(/(\d{2})(?=\d)/g, '$1 ');

// ── QR personnel ──

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Le QR ne porte qu'un jeton : ni nom, ni numéro. */
export const urlVendeur = (origine: string, jeton: string) => `${urlSimu(origine)}?v=${jeton}`;
export function lireJeton(recherche: string): string | null {
  const v = new URLSearchParams(recherche).get('v');
  return v && UUID.test(v) ? v.toLowerCase() : null;
}

// ── Ce qui compte pour une simulation ──

/** Réglages stables pendant ce délai : le vendeur lit le résultat, il ne tape plus. */
export const DELAI_LECTURE_MS = 3000;
/** Sans activité pendant ce délai, un nouveau montant est un nouveau client. */
export const PAUSE_CLIENT_MS = 10 * 60000;

/** Simulation en cours, gardée sur le téléphone. Jamais envoyée telle quelle : elle porte le prix. */
export interface SuiviClient { id: string; prix: number; segment: CodeSegment; jour: string; derniere: number; pdf: boolean }

/**
 * Même client → même simulation : changer la durée, l'avance, ou corriger le prix dans
 * la foulée ne compte pas. Nouveau client : un autre jour, ou un autre prix ou profil
 * après dix minutes sans activité, ou après l'envoi du PDF au client précédent.
 */
export function suivreClient(
  prec: SuiviClient | null, p: { prix: number; segment: CodeSegment }, maintenant: Date, jour: string, id: string,
): { suivi: SuiviClient; nouvelle: boolean } {
  const t = maintenant.getTime();
  const nouvelle = !prec || prec.jour !== jour
    || ((prec.prix !== p.prix || prec.segment !== p.segment) && (prec.pdf || t - prec.derniere >= PAUSE_CLIENT_MS));
  const base = nouvelle ? { id, jour, pdf: false } : { id: prec.id, jour: prec.jour, pdf: prec.pdf };
  return { suivi: { ...base, prix: p.prix, segment: p.segment, derniere: t }, nouvelle };
}

// ── Démonstration (aucun serveur) ──

export function classementDemo(showrooms: { id: string; marque: string; zone: string; ville: string }[], maintenant = new Date()): Classement {
  const il_y_a = (j: number) => new Date(maintenant.getTime() - j * 86400000).toISOString();
  const r: Reglages = { periode_jours: 30, seuil_simulations: 5, jours_differents: 3, delai_apres_visite: 14 };
  const L: [string, StatutVendeur, number, number, number, number | null, number][] = [
    ['Yassine Berrada', 'ambassadeur', 11, 8, 5, 0, 26], ['Nadia Fassi', 'ambassadeur', 6, 5, 2, 2, 21],
    ['Omar Tazi', 'encourager', 5, 4, 1, 1, 6], ['Salma Idrissi', 'encourager', 3, 2, 1, 4, 19],
    ['Hicham Alaoui', 'encourager', 1, 1, 0, 9, 24], ['Karim Bennis', 'silencieux', 0, 0, 0, null, 22], ['Rime Chraibi', 'silencieux', 0, 0, 0, null, 3],
  ];
  return {
    calcule_at: maintenant.toISOString(), reglages: r,
    vendeurs: showrooms.length ? L.map(([nom, statut, simulations, jours, pdf, d, visite], i) => {
      const s = showrooms[(i * 4) % showrooms.length];
      return {
        id: `demo-${i}`, showroom_id: s.id, nom, telephone: i === 6 ? null : `+21260000000${i}`, lieu: `${s.marque} — ${s.zone}`, ville: s.ville,
        origine: 'visite', reference: il_y_a(visite).slice(0, 10), ouvert_at: i === 6 ? null : il_y_a(visite),
        simulations, jours, pdf, derniere: d === null ? null : il_y_a(d),
        confirmation: visite < r.delai_apres_visite ? il_y_a(visite - r.delai_apres_visite).slice(0, 10) : null, statut,
      };
    }) : [],
  };
}
