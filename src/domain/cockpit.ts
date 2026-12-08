// Cockpit Direction — compléments de la RPC `cockpit(p_jours)` (migration
// 20261211000000_cockpit_direction) et lecture « direction » des indicateurs.
// calculerCockpit() en est le miroir pour le mode démonstration et les tests.

import { joursDepuis, SEUIL_COUVERTURE_J } from './reseau';
import { jourCasablanca, pourcentage, type Pilotage } from './pilotage';
import type { Contact, Showroom, VisiteLocale } from './types';

export interface Semaine { debut: string; visites: number; conformes: number; demos: number; verbatims: number; couverts: number; sites: number }
export interface MembreEquipe {
  user_id: string; nom: string; agence: string;
  visites: number; conformes: number; presents: number; sites: number; demos: number; derniere: string | null;
}
export interface VerbatimRecent {
  contenu: string; attentes: string[]; created_at: string; showroom_id: string; ville: string; lieu: string;
}

export interface Cockpit {
  precedent: { visites_totales: number; visites_conformes: number; demonstrations: number; verbatims: number } | null;
  semaines: Semaine[];
  qualite: {
    duree_mediane_s: number | null;
    gestes: { geste: number; realises: number; total: number }[];
    motifs: { geste: number; motif: string; n: number }[];
    contacts_par_pdv: number | null;
    pdv_animes: number;
    verbatims_30j: number;
  };
  equipe: MembreEquipe[];
  financeurs: { cle: string; sites: number; couverts: number }[];
  activite_ville: { cle: string; visites: number; conformes: number }[];
  verbatims_recents: VerbatimRecent[];
  top_pdv: { showroom_id: string; nom: string; ville: string; visites: number }[];
  jamais_visites: number;
}

/** Objectifs du pilote — brief §2 (« Définition du succès »), trois mois après déploiement. */
export const OBJECTIFS = {
  couverture: 50,       // % à 30 jours (point de départ de l'étude : 33 %)
  couvertureDepart: 33,
  dureeMaxS: 120,       // temps médian de saisie
  contactsParPdv: 2,    // contacts nominatifs par point de vente animé
  verbatimsMois: 40,    // verbatims collectés par mois
} as const;

/** Variation en points ou en valeur ; null si pas de période de comparaison. */
export function variation(actuel: number, precedent: number | undefined | null): number | null {
  return precedent === undefined || precedent === null ? null : actuel - precedent;
}

const lieu = (s: Showroom) => {
  const l = s.zone && s.zone !== '—' ? s.zone : s.point_de_vente;
  return l ? `${s.marque} — ${l}` : s.marque;
};

function mediane(x: number[]): number | null {
  if (!x.length) return null;
  const t = [...x].sort((a, b) => a - b);
  const m = Math.floor(t.length / 2);
  return t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2;
}

/** Lundi (AAAA-MM-JJ) de la semaine d'une date de Casablanca. */
function lundiDe(jour: string): string {
  const d = new Date(`${jour}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
const plusJours = (jour: string, n: number) => {
  const d = new Date(`${jour}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const ecart = (a: string, b: string) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86400000);

export function calculerCockpit(
  showrooms: Showroom[], visites: VisiteLocale[], contacts: Contact[], jours: number | null,
  equipe: { user_id: string; nom: string; agence: string }[], maintenant = new Date(),
): Cockpit {
  const j = jourCasablanca(maintenant);
  const debut = jours === null ? '2000-01-01' : plusJours(j, -jours);
  const entre = (d: string, a: string, b: string) => { const x = jourCasablanca(d); return x >= a && x <= b; };
  const vp = visites.filter((v) => entre(v.debut_at, debut, j));
  const geste = (v: VisiteLocale, n: number) => v.gestes.find((g) => g.geste === n);
  const demos = (v: VisiteLocale) => { const g = geste(v, 3); return g?.realise ? Number(g.payload.demos ?? 0) : 0; };
  const aVerbatim = (v: VisiteLocale) => !!geste(v, 4)?.realise;

  const actifs = showrooms.filter((s) => s.actif);
  const derniere = new Map<string, string>();
  for (const v of visites) {
    const d = jourCasablanca(v.debut_at);
    if ((derniere.get(v.showroom_id) ?? '') < d) derniere.set(v.showroom_id, d);
  }
  const couvert = (s: Showroom) => { const d = derniere.get(s.id); return !!d && ecart(j, d) <= SEUIL_COUVERTURE_J; };

  let precedent: Cockpit['precedent'] = null;
  if (jours !== null) {
    const pd = plusJours(j, -2 * jours - 1), pf = plusJours(j, -jours - 1);
    const vv = visites.filter((v) => entre(v.debut_at, pd, pf));
    precedent = {
      visites_totales: vv.length,
      visites_conformes: vv.filter((v) => v.conforme).length,
      demonstrations: vv.reduce((n, v) => n + demos(v), 0),
      verbatims: visites.filter((v) => aVerbatim(v) && entre(v.fin_at, pd, pf)).length,
    };
  }

  const lundi = lundiDe(j);
  const semaines: Semaine[] = [];
  for (let n = 11; n >= 0; n--) {
    const a = plusJours(lundi, -7 * n), b = plusJours(a, 6), ref = b < j ? b : j;
    const vs = visites.filter((v) => entre(v.debut_at, a, b));
    semaines.push({
      debut: a, visites: vs.length, conformes: vs.filter((v) => v.conforme).length, sites: actifs.length,
      demos: vs.reduce((x, v) => x + demos(v), 0), verbatims: visites.filter((v) => aVerbatim(v) && entre(v.fin_at, a, b)).length,
      couverts: actifs.filter((s) => visites.some((v) => v.showroom_id === s.id && entre(v.debut_at, plusJours(ref, -30), ref))).length,
    });
  }

  const gestesP = vp.flatMap((v) => v.gestes);
  const parGeste = [1, 2, 3, 4, 5].map((n) => {
    const g = gestesP.filter((x) => x.geste === n);
    return { geste: n, realises: g.filter((x) => x.realise).length, total: g.length };
  }).filter((x) => x.total > 0);
  const motifs = new Map<string, { geste: number; motif: string; n: number }>();
  for (const g of gestesP) {
    if (g.realise || !g.motif_echec) continue;
    const k = `${g.geste}|${g.motif_echec}`;
    const m = motifs.get(k) ?? { geste: g.geste, motif: g.motif_echec, n: 0 };
    m.n++;
    motifs.set(k, m);
  }
  const animes = actifs.filter(couvert);
  const nbContacts = contacts.filter((c) => animes.some((s) => s.id === c.showroom_id)).length;

  const parVille = new Map<string, { cle: string; visites: number; conformes: number }>();
  const parId = new Map(showrooms.map((s) => [s.id, s]));
  for (const v of vp) {
    const s = parId.get(v.showroom_id);
    if (!s) continue;
    const x = parVille.get(s.ville) ?? { cle: s.ville, visites: 0, conformes: 0 };
    x.visites++;
    if (v.conforme) x.conformes++;
    parVille.set(s.ville, x);
  }
  const parPdv = new Map<string, number>();
  for (const v of vp) parPdv.set(v.showroom_id, (parPdv.get(v.showroom_id) ?? 0) + 1);
  const fin = new Map<string, { cle: string; sites: number; couverts: number }>();
  for (const s of actifs) {
    const x = fin.get(s.financeur) ?? { cle: s.financeur, sites: 0, couverts: 0 };
    x.sites++;
    if (couvert(s)) x.couverts++;
    fin.set(s.financeur, x);
  }

  return {
    precedent,
    semaines,
    qualite: {
      duree_mediane_s: mediane(vp.map((v) => Math.max(0, Math.round((Date.parse(v.fin_at) - Date.parse(v.debut_at)) / 1000)))),
      gestes: parGeste,
      motifs: [...motifs.values()].sort((a, b) => b.n - a.n || a.geste - b.geste).slice(0, 6),
      contacts_par_pdv: animes.length ? Math.round((nbContacts / animes.length) * 10) / 10 : null,
      pdv_animes: animes.length,
      verbatims_30j: visites.filter((v) => aVerbatim(v) && entre(v.fin_at, plusJours(j, -30), j)).length,
    },
    equipe: equipe.map((m) => {
      const mv = vp.filter((v) => v.user_id === m.user_id);
      const toutes = visites.filter((v) => v.user_id === m.user_id).map((v) => v.debut_at).sort();
      return {
        ...m, visites: mv.length, conformes: mv.filter((v) => v.conforme).length,
        presents: mv.filter((v) => v.presence_statut === 'present').length,
        sites: new Set(mv.map((v) => v.showroom_id)).size, demos: mv.reduce((n, v) => n + demos(v), 0),
        derniere: toutes.at(-1) ?? null,
      };
    }).sort((a, b) => b.visites - a.visites || a.agence.localeCompare(b.agence, 'fr')),
    financeurs: [...fin.values()].sort((a, b) => b.sites - a.sites),
    activite_ville: [...parVille.values()].sort((a, b) => b.visites - a.visites || a.cle.localeCompare(b.cle, 'fr')),
    verbatims_recents: vp.filter(aVerbatim).sort((a, b) => b.fin_at.localeCompare(a.fin_at)).slice(0, 8).map((v) => {
      const s = parId.get(v.showroom_id);
      const g4 = geste(v, 4)!;
      return {
        contenu: String(g4.payload.contenu ?? ''), attentes: (g4.payload.attentes as string[] | undefined) ?? [],
        created_at: v.fin_at, showroom_id: v.showroom_id, ville: s?.ville ?? '', lieu: s ? lieu(s) : '',
      };
    }),
    top_pdv: [...parPdv].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) => {
      const s = parId.get(id);
      return { showroom_id: id, nom: s ? lieu(s) : id, ville: s?.ville ?? '', visites: n };
    }),
    jamais_visites: actifs.filter((s) => !derniere.has(s.id)).length,
  };
}

// ─────────────────────────────────────────────────────────────
// Lecture direction : agrégats et points d'attention
// ─────────────────────────────────────────────────────────────

export interface Agence { agence: string; commerciaux: number; actifs: number; visites: number; conformes: number; presents: number; demos: number }

/** Regroupe l'activité des commerciaux par agence ; les agences les plus actives d'abord. */
export function parAgence(equipe: MembreEquipe[]): Agence[] {
  const m = new Map<string, Agence>();
  for (const e of equipe) {
    const a = m.get(e.agence) ?? { agence: e.agence, commerciaux: 0, actifs: 0, visites: 0, conformes: 0, presents: 0, demos: 0 };
    a.commerciaux++;
    if (e.visites > 0) a.actifs++;
    a.visites += e.visites;
    a.conformes += e.conformes;
    a.presents += e.presents;
    a.demos += e.demos;
    m.set(e.agence, a);
  }
  return [...m.values()].sort((a, b) => b.visites - a.visites || b.conformes - a.conformes || a.agence.localeCompare(b.agence, 'fr'));
}

export type NiveauAttention = 'alerte' | 'vigilance' | 'positif';
export interface PointAttention { niveau: NiveauAttention; titre: string; detail: string }

/** Trois à cinq constats rédigés, les plus urgents d'abord. */
export function pointsAttention(p: Pilotage, c: Cockpit | null): PointAttention[] {
  const r: PointAttention[] = [];
  const cov = pourcentage(p.reseau.couverts, p.reseau.sites);
  const sansPassage = p.alertes.filter((a) => a.type === 'sans_passage_30j').length;
  const rdv = p.alertes.filter((a) => a.type === 'rdv_echu').length;

  if (p.reseau.sites > 0 && cov < OBJECTIFS.couverture) {
    const manque = Math.ceil((OBJECTIFS.couverture / 100) * p.reseau.sites) - p.reseau.couverts;
    r.push({ niveau: cov < OBJECTIFS.couvertureDepart ? 'alerte' : 'vigilance', titre: `${manque} points de vente à animer pour atteindre 50 %`,
      detail: `Couverture à 30 jours : ${cov} % (${p.reseau.couverts} sur ${p.reseau.sites}).` });
  } else if (p.reseau.sites > 0) {
    r.push({ niveau: 'positif', titre: 'Objectif de couverture atteint', detail: `${cov} % du réseau animé dans les 30 derniers jours.` });
  }
  const villes = p.par_ville.filter((v) => v.sites >= 5).map((v) => ({ ...v, p: pourcentage(v.couverts, v.sites) }));
  if (villes.length > 1) {
    const pire = [...villes].sort((a, b) => a.p - b.p || b.sites - a.sites)[0];
    const meilleure = [...villes].sort((a, b) => b.p - a.p || b.sites - a.sites)[0];
    if (meilleure.p > pire.p) {
      r.push({ niveau: 'vigilance', titre: `${pire.cle} : ville la moins couverte`, detail: `${pire.p} % contre ${meilleure.p} % à ${meilleure.cle}, ${pire.sites - pire.couverts} points de vente à relancer.` });
    }
  }
  if (rdv > 0) r.push({ niveau: 'alerte', titre: `${rdv} passage${rdv > 1 ? 's' : ''} annoncé${rdv > 1 ? 's' : ''} non tenu${rdv > 1 ? 's' : ''}`, detail: 'Date promise au geste 5 dépassée de plus de 7 jours.' });
  if (c) {
    const g = c.qualite.gestes.filter((x) => x.total >= 3).map((x) => ({ ...x, p: pourcentage(x.realises, x.total) })).sort((a, b) => a.p - b.p)[0];
    if (g && g.p < 80) r.push({ niveau: 'vigilance', titre: `Geste ${g.geste} réalisé dans ${g.p} % des visites`, detail: 'Le maillon le plus faible du protocole sur la période.' });
    const d = c.qualite.duree_mediane_s;
    if (d !== null && d > OBJECTIFS.dureeMaxS) r.push({ niveau: 'alerte', titre: 'Saisie trop longue', detail: `Temps médian ${Math.round(d)} s pour un objectif de 120 s : le produit doit rester sous deux minutes.` });
    const inactifs = c.equipe.filter((e) => e.visites === 0).length;
    if (c.equipe.length && inactifs > 0 && inactifs < c.equipe.length) {
      r.push({ niveau: 'vigilance', titre: `${inactifs} compte${inactifs > 1 ? 's' : ''} terrain sans visite`, detail: 'Aucune visite consignée sur la période sélectionnée.' });
    }
  }
  if (sansPassage > 0 && !r.some((x) => x.niveau === 'alerte')) {
    r.push({ niveau: 'vigilance', titre: `${sansPassage} points de vente sans passage depuis 30 jours`, detail: 'Liste détaillée dans l’onglet Réseau.' });
  }
  const ordre: Record<NiveauAttention, number> = { alerte: 0, vigilance: 1, positif: 2 };
  return r.sort((a, b) => ordre[a.niveau] - ordre[b.niveau]).slice(0, 5);
}

/** Jours écoulés depuis la dernière visite d'un membre (null : jamais). */
export const joursSansVisite = (m: MembreEquipe, maintenant = new Date()) => joursDepuis(m.derniere, maintenant);
