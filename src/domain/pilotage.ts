// Lot 2 — indicateurs du pilotage (brief §7) et export CSV (§9).
// En production, le calcul est fait par la RPC `pilotage` (Postgres) ; ces
// fonctions en sont le miroir, pour le mode démonstration et pour les tests.

import { joursDepuis, SEUIL_COUVERTURE_J } from './reseau';
import type { Financeur, Showroom, VisiteLocale } from './types';

export type TypeAlerte = 'sans_passage_30j' | 'rdv_echu';

export interface Barre { cle: string; sites: number; couverts: number }

export interface AlertePilotage {
  showroom_id: string;
  type: TypeAlerte;
  derniere_visite: string | null;
  ville: string;
  groupe: string;
  marque: string;
  zone: string;
  point_de_vente: string | null;
  financeur: Financeur;
}

/** Forme de la réponse de la RPC `pilotage(p_jours)`. */
export interface Pilotage {
  calcule_at: string;
  periode: { debut: string | null; fin: string; jours: number | null };
  visites_totales: number;
  visites_conformes: number;
  demonstrations: number;
  verbatims: number;
  reseau: { sites: number; couverts: number };
  par_ville: Barre[];
  par_groupe: Barre[];
  attentes: { attente: string; citations: number }[];
  alertes: AlertePilotage[];
}

/** Sélecteur de période du prototype : 30 jours, trimestre, depuis le lancement. */
export const PERIODES: readonly { jours: number | null; libelle: string }[] = [
  { jours: 30, libelle: '30 jours' },
  { jours: 90, libelle: 'Trimestre' },
  { jours: null, libelle: 'Depuis le lancement' },
];

/** Pourcentage entier ; 0 si le périmètre est vide. */
export function pourcentage(n: number, d: number): number {
  return d > 0 ? Math.round((n / d) * 100) : 0;
}

/** Seuil d'affichage en rouge : sous 50 % (objectif de couverture à 3 mois, brief §2). */
export const SEUIL_COUVERTURE_BAS = 50;

const groupe = (s: Showroom) => s.groupe ?? 'Indépendant';

/** Date du jour à Casablanca, AAAA-MM-JJ. */
export function jourCasablanca(d: Date | string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(d));
}

function geste(v: VisiteLocale, n: number) {
  return v.gestes.find((g) => g.geste === n);
}

/**
 * Calcul complet du tableau de bord (miroir de la RPC) :
 *   visites_conformes(P), visites_totales(P), demonstrations(P), verbatims(P) sur la période ;
 *   taux_couverture(F) = sites actifs couverts (RM-06) / sites ACTIFS du périmètre — jamais / sites visités ;
 *   alertes RM-07 (> 30 j sans passage ou jamais visité) et RM-08 (date annoncée dépassée de plus de 7 j).
 */
export function calculerPilotage(showrooms: Showroom[], visites: VisiteLocale[], jours: number | null, maintenant = new Date()): Pilotage {
  const fin = jourCasablanca(maintenant);
  const debut = jours === null ? null : jourCasablanca(new Date(maintenant.getTime() - jours * 86400000));
  const dansP = (d: string) => { const j = jourCasablanca(d); return (debut === null || j >= debut) && j <= fin; };

  const vp = visites.filter((v) => dansP(v.debut_at));
  const derniere = new Map<string, VisiteLocale>();
  for (const v of visites) {
    const d = derniere.get(v.showroom_id);
    if (!d || v.debut_at > d.debut_at) derniere.set(v.showroom_id, v);
  }
  const actifs = showrooms.filter((s) => s.actif);
  // RM-06
  const couvert = (s: Showroom) => {
    const j = joursDepuis(derniere.get(s.id)?.debut_at ?? null, maintenant);
    return j !== null && j <= SEUIL_COUVERTURE_J;
  };

  const barres = (cle: (s: Showroom) => string): Barre[] => {
    const m = new Map<string, Barre>();
    for (const s of actifs) {
      const k = cle(s);
      const b = m.get(k) ?? { cle: k, sites: 0, couverts: 0 };
      b.sites++;
      if (couvert(s)) b.couverts++;
      m.set(k, b);
    }
    return [...m.values()].sort((a, b) => b.sites - a.sites || a.cle.localeCompare(b.cle, 'fr'));
  };

  const att = new Map<string, number>();
  let verbatims = 0;
  for (const v of visites) {
    const g4 = geste(v, 4);
    if (!g4?.realise || !dansP(v.fin_at)) continue; // verbatims(P) : date de création = clôture
    verbatims++;
    for (const a of (g4.payload.attentes as string[] | undefined) ?? []) att.set(a, (att.get(a) ?? 0) + 1);
  }

  const alertes: AlertePilotage[] = [];
  for (const s of actifs) {
    const d = derniere.get(s.id);
    const base = {
      showroom_id: s.id, derniere_visite: d?.debut_at ?? null, ville: s.ville, groupe: groupe(s),
      marque: s.marque, zone: s.zone, point_de_vente: s.point_de_vente ?? null, financeur: s.financeur,
    };
    if (!couvert(s)) alertes.push({ ...base, type: 'sans_passage_30j' }); // RM-07
    const g5 = d && geste(d, 5);
    const cible = g5?.realise ? (g5.payload.date_cible as string | undefined) : undefined;
    if (cible && joursDepuis(`${cible}T12:00:00Z`, maintenant)! > 7) alertes.push({ ...base, type: 'rdv_echu' }); // RM-08
  }
  alertes.sort((a, b) => (a.type === b.type ? 0 : a.type === 'sans_passage_30j' ? -1 : 1)
    || (a.derniere_visite ?? '').localeCompare(b.derniere_visite ?? ''));

  return {
    calcule_at: maintenant.toISOString(),
    periode: { debut, fin, jours },
    visites_totales: vp.length,
    visites_conformes: vp.filter((v) => v.conforme).length,
    demonstrations: vp.reduce((n, v) => {
      const g3 = geste(v, 3);
      return n + (g3?.realise ? Number(g3.payload.demos ?? 0) : 0);
    }, 0),
    verbatims,
    reseau: { sites: actifs.length, couverts: actifs.filter(couvert).length },
    par_ville: barres((s) => s.ville),
    par_groupe: barres(groupe),
    attentes: [...att].map(([attente, citations]) => ({ attente, citations }))
      .sort((a, b) => b.citations - a.citations || a.attente.localeCompare(b.attente, 'fr')).slice(0, 5),
    alertes,
  };
}

// ─────────────────────────────────────────────────────────────
// EXPORT CSV — §9 : une ligne par visite, UTF-8 avec BOM, séparateur « ; »
// (ouverture directe sous Excel en configuration marocaine).
// ─────────────────────────────────────────────────────────────

/** Ligne rendue par la RPC `export_visites`. */
export interface LigneExport {
  debut_at: string;
  ville: string;
  groupe: string;
  point_de_vente: string;
  conforme: boolean;
  duree_s: number;
  contacts: number;
  demos: number;
  attentes: string;
  verbatim: string;
}

export const ENTETES_CSV = ['Date', 'Heure', 'Ville', 'Groupe', 'Point de vente', 'Conforme', 'Duree_s', 'Contacts', 'Demos', 'Attentes', 'Verbatim'];

/** Champ CSV : guillemets si nécessaire, guillemets internes doublés, sauts de ligne aplatis. */
export function champCsv(x: string | number): string {
  const s = String(x).replace(/\r?\n/g, ' ');
  return /[;"]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
}

export function versCsv(lignes: LigneExport[]): string {
  const fmtD = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Casablanca', day: '2-digit', month: '2-digit', year: 'numeric' });
  const fmtH = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit' });
  const l = [ENTETES_CSV.join(';')];
  for (const v of lignes) {
    const d = new Date(v.debut_at);
    l.push([fmtD.format(d), fmtH.format(d), v.ville, v.groupe, v.point_de_vente, v.conforme ? 'Oui' : 'Non',
      v.duree_s, v.contacts, v.demos, v.attentes, v.verbatim].map(champCsv).join(';'));
  }
  return `﻿${l.join('\r\n')}\r\n`;
}

/** Lignes d'export calculées depuis les visites locales (mode démonstration). */
export function lignesExportLocales(showrooms: Showroom[], visites: VisiteLocale[], debut: string, fin: string): LigneExport[] {
  const parId = new Map(showrooms.map((s) => [s.id, s]));
  return visites
    .filter((v) => { const j = jourCasablanca(v.debut_at); return j >= debut && j <= fin; })
    .sort((a, b) => a.debut_at.localeCompare(b.debut_at))
    .map((v) => {
      const s = parId.get(v.showroom_id);
      const g1 = geste(v, 1), g3 = geste(v, 3), g4 = geste(v, 4);
      const lieu = s && (s.zone && s.zone !== '—' ? s.zone : s.point_de_vente);
      return {
        debut_at: v.debut_at,
        ville: s?.ville ?? '',
        groupe: s ? groupe(s) : '',
        point_de_vente: s ? (lieu ? `${s.marque} — ${lieu}` : s.marque) : '',
        conforme: v.conforme,
        duree_s: Math.max(0, Math.round((Date.parse(v.fin_at) - Date.parse(v.debut_at)) / 1000)),
        contacts: g1?.realise ? ((g1.payload.contacts as unknown[] | undefined) ?? []).length : 0,
        demos: g3?.realise ? Number(g3.payload.demos ?? 0) : 0,
        attentes: g4?.realise ? ((g4.payload.attentes as string[] | undefined) ?? []).join(' / ') : '',
        verbatim: g4?.realise ? String(g4.payload.contenu ?? '') : '',
      };
    });
}

/** Les 12 derniers mois, le plus récent d'abord : { cle: '2026-12', libelle: 'décembre 2026', debut, fin }. */
export function moisExport(maintenant = new Date(), n = 12) {
  const [a, m] = jourCasablanca(maintenant).split('-').map(Number);
  const r: { cle: string; libelle: string; debut: string; fin: string }[] = [];
  for (let i = 0; i < n; i++) {
    const d = new Date(Date.UTC(a, m - 1 - i, 1));
    const f = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
    const iso = (x: Date) => x.toISOString().slice(0, 10);
    r.push({
      cle: iso(d).slice(0, 7),
      libelle: d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
      debut: iso(d),
      fin: iso(f),
    });
  }
  return r;
}

// ─────────────────────────────────────────────────────────────
// Contrôle de présence GPS (RM-05 révisée, 100 m) — miroir de la RPC
// `pilotage_presence(p_jours)`.
// ─────────────────────────────────────────────────────────────
export interface PositionAValider {
  id: string;
  showroom_id: string;
  point_de_vente: string;
  adresse: string | null;
  ville: string;
  lat: number;
  lng: number;
  precision_m: number;
  mesuree_at: string;
  par: string;
  agence: string | null;
}

export interface PresencePilotage {
  visites: number;
  present: number;
  hors_perimetre: number;
  non_verifiable: number;
  non_effectue: number;
  /** sites physiques actifs (un site porte souvent plusieurs marques) */
  sites: number;
  sites_geolocalises: number;
  a_valider: PositionAValider[];
}

const cleSite = (s: Showroom) => `${s.point_de_vente ?? s.code}|${s.adresse ?? ''}|${s.ville}`.toLowerCase();

export function calculerPresence(showrooms: Showroom[], visites: VisiteLocale[], jours: number | null, maintenant = new Date()): PresencePilotage {
  const fin = jourCasablanca(maintenant);
  const debut = jours === null ? null : jourCasablanca(new Date(maintenant.getTime() - jours * 86400000));
  const vp = visites.filter((v) => { const j = jourCasablanca(v.debut_at); return (debut === null || j >= debut) && j <= fin; });
  const sites = new Map<string, boolean>();
  for (const s of showrooms.filter((x) => x.actif)) sites.set(cleSite(s), (sites.get(cleSite(s)) ?? false) || s.lat !== null);
  const parId = new Map(showrooms.map((s) => [s.id, s]));
  return {
    visites: vp.length,
    present: vp.filter((v) => v.presence_statut === 'present').length,
    hors_perimetre: vp.filter((v) => v.presence_statut === 'hors_perimetre').length,
    non_verifiable: vp.filter((v) => v.presence_statut === 'non_verifiable').length,
    non_effectue: vp.filter((v) => !v.presence_statut).length,
    sites: sites.size,
    sites_geolocalises: [...sites.values()].filter(Boolean).length,
    a_valider: visites.filter((v) => v.position_proposee && parId.get(v.showroom_id)?.lat === null).map((v) => {
      const s = parId.get(v.showroom_id)!;
      return {
        id: v.id, showroom_id: s.id, point_de_vente: s.point_de_vente ?? s.marque, adresse: s.adresse ?? null, ville: s.ville,
        lat: v.position_proposee!.lat, lng: v.position_proposee!.lng, precision_m: v.position_proposee!.precision_m,
        mesuree_at: v.position_proposee!.at, par: 'Démonstration', agence: null,
      };
    }),
  };
}
