// Logique du protocole en cinq gestes — brief §6 et §8.2.
// Fonctions pures : testées dans protocole.test.ts.

import type {
  EtatGestes, GestePayload, NumeroGeste, Presence, Traitement,
  VisiteCloturee, VisiteEnCours,
} from './types';

export const NUMEROS: NumeroGeste[] = [1, 2, 3, 4, 5];

/** Libellés du prototype v2 (font foi pour l'affichage). */
export const GESTES: Record<NumeroGeste, { titre: string; sousTitre: string; motifNonRealisable: string | null }> = {
  1: { titre: 'Se présenter au plateau', sousTitre: 'Identifier nommément deux conseillers', motifNonRealisable: 'plateau inaccessible' },
  2: { titre: 'Laisser une trace', sousTitre: 'Carte, fiche argumentaire, PLV', motifNonRealisable: 'PLV refusée par le site' },
  3: { titre: 'Faire une démonstration', sousTitre: 'Une simulation devant un conseiller', motifNonRealisable: 'aucun conseiller disponible' },
  4: { titre: 'Recueillir une attente', sousTitre: 'Une question ouverte, une réponse notée', motifNonRealisable: 'échange trop court' },
  5: { titre: 'Fixer le passage suivant', sousTitre: 'Une date de retour, même indicative', motifNonRealisable: null },
};

export const ATTENTES = [
  'Animation', 'Simulateur', 'Délais', 'Commissionnement', 'Événementiel',
  "Critères d'éligibilité", 'Formation', 'PLV',
];

export const FONCTIONS = [
  'Conseiller commercial', 'Chef des ventes', 'Directeur de site', 'Administration des ventes',
];

export const OBJECTIF_CONTACTS = 2; // RM-03

export function saisieVide(): EtatGestes {
  return {
    g1: { contacts: [] },
    g2: { supports: { carte: false, fiche: false, plv: false } },
    g3: { demos: 0, modele: '' },
    g4: { contenu: '', attentes: [] },
    g5: { dans_jours: null },
  };
}

export function nouvelleVisite(showroom_id: string, maintenant = new Date(), id: string = crypto.randomUUID()): VisiteEnCours {
  return {
    id,
    showroom_id,
    debut_at: maintenant.toISOString(),
    saisie: saisieVide(),
    traitements: { 1: { statut: 'a_faire' }, 2: { statut: 'a_faire' }, 3: { statut: 'a_faire' }, 4: { statut: 'a_faire' }, 5: { statut: 'a_faire' } },
    presence: null,
  };
}

/** Le geste peut-il être déclaré réalisé avec la saisie actuelle ? */
export function gestePeutEtreRealise(n: NumeroGeste, s: EtatGestes): boolean {
  switch (n) {
    case 1: return s.g1.contacts.length >= 1; // RM-03 : un seul suffit, deux est l'objectif
    case 2: return s.g2.supports.carte || s.g2.supports.fiche || s.g2.supports.plv;
    case 3: return s.g3.demos >= 1 && s.g3.modele.trim().length > 0; // RM-04
    case 4: return s.g4.contenu.trim().length > 3;
    case 5: return s.g5.dans_jours !== null;
  }
}

export function estTraite(t: Traitement): boolean {
  return t.statut !== 'a_faire';
}

export function gestesTraites(v: VisiteEnCours): number {
  return NUMEROS.filter((n) => estTraite(v.traitements[n])).length;
}

/** RM-01 : clôture possible seulement si les cinq gestes sont traités. */
export function peutCloturer(v: VisiteEnCours): boolean {
  return gestesTraites(v) === 5;
}

/** RM-02 : conforme si et seulement si les cinq gestes sont réalisés. */
export function estConforme(v: VisiteEnCours): boolean {
  return NUMEROS.every((n) => v.traitements[n].statut === 'realise');
}

/** Premier geste non traité après n (ouverture automatique du suivant, §8.2). */
export function gesteSuivant(v: VisiteEnCours, apres: NumeroGeste): NumeroGeste | null {
  const ordre = [...NUMEROS.filter((n) => n > apres), ...NUMEROS.filter((n) => n < apres)];
  return ordre.find((n) => !estTraite(v.traitements[n])) ?? null;
}

export function realiser(v: VisiteEnCours, n: NumeroGeste): VisiteEnCours {
  if (!gestePeutEtreRealise(n, v.saisie)) return v;
  return { ...v, traitements: { ...v.traitements, [n]: { statut: 'realise' } } };
}

export function declarerNonRealisable(v: VisiteEnCours, n: NumeroGeste, motif: string): VisiteEnCours {
  const m = motif.trim();
  if (!m) return v; // RM-01 : jamais sans motif
  return { ...v, traitements: { ...v.traitements, [n]: { statut: 'non_realisable', motif: m } } };
}

/** Normalisation des noms de contact — RM-09 (même règle que l'index SQL). */
export function normaliserNom(nom: string): string {
  return nom.trim().replace(/\s+/g, ' ');
}

export function memeNom(a: string, b: string): boolean {
  return normaliserNom(a).toLocaleLowerCase('fr') === normaliserNom(b).toLocaleLowerCase('fr');
}

export function ajouterContact(s: EtatGestes, nom: string, fonction: string, contact_id?: string): EtatGestes {
  const n = normaliserNom(nom);
  if (!n || s.g1.contacts.some((c) => memeNom(c.nom, n))) return s;
  return { ...s, g1: { contacts: [...s.g1.contacts, { nom: n, fonction, ...(contact_id ? { contact_id } : {}) }] } };
}

export function retirerContact(s: EtatGestes, nom: string): EtatGestes {
  return { ...s, g1: { contacts: s.g1.contacts.filter((c) => !memeNom(c.nom, nom)) } };
}

export function ajouterJours(d: Date, jours: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + jours);
  return r;
}

/** Date au format AAAA-MM-JJ dans le fuseau Africa/Casablanca (§7). */
export function dateCasablanca(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

function payloadGeste(n: NumeroGeste, s: EtatGestes, fin: Date): Record<string, unknown> {
  switch (n) {
    case 1: return { contacts: s.g1.contacts };
    case 2: return { supports: s.g2.supports };
    case 3: return { demos: s.g3.demos, modele: s.g3.modele.trim() };
    // le serveur crée le verbatim et remplace ce contenu par { verbatim_id }
    case 4: return { contenu: s.g4.contenu.trim(), attentes: s.g4.attentes };
    case 5: {
      const j = s.g5.dans_jours;
      return j ? { dans_jours: j, date_cible: dateCasablanca(ajouterJours(fin, j)) } : {};
    }
  }
}

/** Fige la visite. Lève une erreur si RM-01 n'est pas respectée. */
export function cloturer(v: VisiteEnCours, fin = new Date()): VisiteCloturee {
  if (!peutCloturer(v)) throw new Error('RM-01 : les cinq gestes doivent être traités avant clôture');
  const gestes: GestePayload[] = NUMEROS.map((n) => {
    const t = v.traitements[n];
    const realise = t.statut === 'realise';
    return {
      geste: n,
      realise,
      motif_echec: t.statut === 'non_realisable' ? t.motif : null,
      payload: realise ? payloadGeste(n, v.saisie, fin) : {},
    };
  });
  const presence: Presence = v.presence ?? { presence_geo: false, distance_m: null };
  return {
    id: v.id,
    showroom_id: v.showroom_id,
    debut_at: v.debut_at,
    fin_at: fin.toISOString(),
    motif: 'signature',
    conforme: estConforme(v),
    presence_geo: presence.presence_geo,
    distance_m: presence.distance_m,
    presence_statut: presence.statut ?? null,
    presence_at: presence.presence_at ?? null,
    precision_m: presence.precision_m ?? null,
    presence_motif: presence.motif ?? null,
    position_proposee: presence.position_proposee ?? null,
    gestes,
  };
}
