// Simulateur Mourabaha Auto (brief §8.5).
//
//   capital    = prix − apport
//   i          = taux_annuel / 12 / 100
//   mensualité = capital × i / (1 − (1 + i)^(−durée))   [i > 0]
//   mensualité = capital / durée                         [Mourabaha Easy, i = 0]
//   marge      = mensualité × durée − capital
//
// Paramètres et mentions À FAIRE VALIDER PAR LA CONFORMITÉ avant la mise en
// production (brief §10.3). Recette : mensualité identique au moteur de
// tarification de la banque sur dix cas de contrôle (docs/recette-simulateur.md).

/** Durées proposées, en mois (prototype). */
export const DUREES = [36, 48, 60, 72, 84] as const;
/** Taux de marge annuel affiché par défaut — à confirmer par la Direction produit. */
export const TAUX_DEFAUT = 6.2;
export const MENTION_SIMULATEUR =
  'Simulation indicative, hors assurance Takaful et frais de dossier. L’offre ferme est délivrée après étude du dossier.';

export interface ParametresSimulation {
  prix: number;
  apport: number;
  duree: number;
  /** taux de marge annuel en % */
  taux: number;
  /** Mourabaha Easy : sans surcoût, i = 0 */
  easy: boolean;
}

export interface ResultatSimulation {
  capital: number;
  mensualite: number;
  marge: number;
  cout_total: number;
}

export const PARAMETRES_DEFAUT: ParametresSimulation = { prix: 220000, apport: 40000, duree: 60, taux: TAUX_DEFAUT, easy: false };

const positif = (x: number) => (Number.isFinite(x) && x > 0 ? x : 0);

export function simuler(p: ParametresSimulation): ResultatSimulation {
  const capital = Math.max(0, positif(p.prix) - positif(p.apport));
  const duree = Math.floor(positif(p.duree));
  if (!duree) return { capital, mensualite: 0, marge: 0, cout_total: capital };
  const i = p.easy ? 0 : positif(p.taux) / 12 / 100;
  const mensualite = i === 0 ? capital / duree : (capital * i) / (1 - Math.pow(1 + i, -duree));
  const cout_total = mensualite * duree;
  return { capital, mensualite, marge: cout_total - capital, cout_total };
}

/** Échéancier : part de capital et part de marge de chaque échéance (amortissement constant). */
export interface Echeance { rang: number; mensualite: number; capital: number; marge: number; restant: number }

export function echeancier(p: ParametresSimulation): Echeance[] {
  const r = simuler(p);
  const duree = Math.floor(positif(p.duree));
  const i = p.easy ? 0 : positif(p.taux) / 12 / 100;
  const lignes: Echeance[] = [];
  let restant = r.capital;
  for (let k = 1; k <= duree; k++) {
    const marge = restant * i;
    const capital = r.mensualite - marge;
    restant = Math.max(0, restant - capital);
    lignes.push({ rang: k, mensualite: r.mensualite, capital, marge, restant: k === duree ? 0 : restant });
  }
  return lignes;
}

/** Montant en dirhams, arrondi à l'unité, espaces fines de milliers. */
export const dh = (x: number) => Math.round(x).toLocaleString('fr-FR').replace(/ | /g, ' ');
/** Mensualité au centime, pour la recette. */
export const dh2 = (x: number) => (Math.round(x * 100) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
