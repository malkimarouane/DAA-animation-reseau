// Simulateur Mourabaha Auto segmenté — reproduction fidèle du classeur
// « SIMULATEUR AUTO BON.xlsx » (feuilles Paramètres et Mourabaha Basique).
//
//   montant          = MAX(0 ; prix d'acquisition − avance)            (D11)
//   taux TTC         = taux HT du segment × coefficient TVA            (Paramètres!D17:D20)
//   mensualité       = PMT(taux TTC / 12 ; durée ; −montant)           (D18)
//   prime Takaful    = montant × taux Takaful annuel / 12              (F18)
//   mensualité totale= mensualité + prime Takaful                      (H18)
//   marge DAA        = mensualité × durée − montant                    (L18)
//   prix de revente  = prix d'acquisition + marge DAA                  (J18)
//   éligible         = durée ≤ durée max du segment                    (N18)
//
// RÈGLE : le taux n'est JAMAIS affiché à l'écran ni transmis dans un lien
// partagé. Il reste interne à ce module (pas d'export des taux).
// Mourabaha Easy : aucun calcul, renvoi vers le concessionnaire.

/** Paramètres!C7 — coefficient TVA sur services financiers. */
const COEF_TVA = 1.1;
/** Paramètres!C8 — taux Takaful annuel. */
const TAUX_TAKAFUL = 0.00605;
/** Paramètres!C11. */
export const VALIDITE_OFFRE = '31 décembre 2026';
/** Même date au format AAAA-MM-JJ : à modifier en même temps que VALIDITE_OFFRE. */
export const VALIDITE_FIN = '2026-12-31';

export type CodeSegment = 'salarie' | 'fonctionnaire' | 'professionnel' | 'societe';
export type Offre = 'basique' | 'easy';

interface Segment { code: CodeSegment; libelle: string; tauxHT: number; dureeMax: number }

/** Paramètres!B17:E20. Les taux restent privés au module. */
const SEGMENTS: readonly Segment[] = [
  { code: 'salarie', libelle: 'Salarié et Retraité', tauxHT: 0.07, dureeMax: 60 },
  { code: 'fonctionnaire', libelle: 'Fonctionnaire', tauxHT: 0.06, dureeMax: 84 },
  { code: 'professionnel', libelle: 'Professionnel vie privée', tauxHT: 0.07, dureeMax: 60 },
  { code: 'societe', libelle: 'Société', tauxHT: 0.079, dureeMax: 60 },
];

/** Segments proposés à l'écran : libellé et durée maximale, sans le taux. */
export const LISTE_SEGMENTS: readonly { code: CodeSegment; libelle: string; dureeMax: number }[] =
  SEGMENTS.map(({ code, libelle, dureeMax }) => ({ code, libelle, dureeMax }));

export const estSegment = (x: unknown): x is CodeSegment => SEGMENTS.some((s) => s.code === x);
const segment = (code: CodeSegment) => SEGMENTS.find((s) => s.code === code) ?? SEGMENTS[0];
export const libelleSegment = (code: CodeSegment) => segment(code).libelle;
export const dureeMax = (code: CodeSegment) => segment(code).dureeMax;

/** Grille de simulation : B18:B30. */
export const DUREES = [12, 24, 36, 48, 60, 72, 84] as const;

export const MENTION_SIMULATEUR =
  'Simulation indicative. La prime Takaful est calculée sur le montant de la Mourabaha. '
  + `Offre valable jusqu’au ${VALIDITE_OFFRE}, sous réserve d’acceptation du dossier.`;
export const MESSAGE_EASY = 'À voir directement avec votre concessionnaire.';

export interface ParametresSimulation {
  offre: Offre;
  segment: CodeSegment;
  /** prix d'acquisition, en DH */
  prix: number;
  /** avance du client, en DH */
  avance: number;
  /** durée retenue pour le résultat principal et le partage */
  duree: number;
}

export const PARAMETRES_DEFAUT: ParametresSimulation = { offre: 'basique', segment: 'salarie', prix: 350000, avance: 0, duree: 60 };

export interface LigneGrille {
  duree: number;
  eligible: boolean;
  /** valeurs absentes quand la durée n'est pas éligible (cellules vides de l'Excel) */
  mensualite?: number;
  takaful?: number;
  mensualiteTotale?: number;
  prixRevente?: number;
  marge?: number;
}

const fini = (x: number) => (Number.isFinite(x) ? x : 0);

/** D11 : montant de la Mourabaha. */
export const montantMourabaha = (p: Pick<ParametresSimulation, 'prix' | 'avance'>) => Math.max(0, fini(p.prix) - fini(p.avance));

/** PMT d'Excel pour un prêt de valeur actuelle `montant` (taux > 0). */
function pmt(tauxPeriode: number, n: number, montant: number): number {
  if (tauxPeriode === 0) return montant / n;
  return (montant * tauxPeriode) / (1 - Math.pow(1 + tauxPeriode, -n));
}

export function ligne(p: ParametresSimulation, duree: number): LigneGrille {
  const s = segment(p.segment);
  if (!(duree <= s.dureeMax)) return { duree, eligible: false };
  const montant = montantMourabaha(p);
  const mensualite = pmt((s.tauxHT * COEF_TVA) / 12, duree, montant);
  const takaful = (montant * TAUX_TAKAFUL) / 12;
  const marge = mensualite * duree - montant;
  return { duree, eligible: true, mensualite, takaful, mensualiteTotale: mensualite + takaful, prixRevente: fini(p.prix) + marge, marge };
}

/** Grille complète, comme la feuille « Mourabaha Basique ». */
export const grille = (p: ParametresSimulation): LigneGrille[] => DUREES.map((d) => ligne(p, d));

/** Durées éligibles pour le segment. */
export const dureesEligibles = (code: CodeSegment) => DUREES.filter((d) => d <= dureeMax(code));

/** Ramène la durée retenue dans les durées éligibles du segment. */
export function dureeValide(code: CodeSegment, duree: number): number {
  const ok = dureesEligibles(code);
  if ((ok as readonly number[]).includes(duree)) return duree;
  return ok.filter((d) => d <= duree).pop() ?? ok[ok.length - 1];
}

/** Montant en dirhams, arrondi à l'unité, espaces fines de milliers. */
export const dh = (x: number) => Math.round(x).toLocaleString('fr-FR').replace(/ | /g, ' ');
/** Montant au centime (format #,##0.00 de l'Excel). */
export const dh2 = (x: number) =>
  (Math.round(x * 100) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/ | /g, ' ');
