// Agences DAR AL AMANE (Agences_DAA.xlsx) — liste de la page de connexion.
// `slug` = table public.agences ; chaque agence a trois comptes : <slug>-1, -2, -3.
// Le matricule (unique) suffit à retrouver le compte : l'utilisateur ne choisit que l'agence.

export interface Agence { slug: string; libelle: string; ville: string }

export const AGENCES: readonly Agence[] = [
  { slug: 'maarif', libelle: 'Maârif', ville: 'Casablanca' },
  { slug: 'ain-chock', libelle: 'Aïn Chock', ville: 'Casablanca' },
  { slug: 'oulfa', libelle: 'Oulfa', ville: 'Casablanca' },
  { slug: 'sidi-bernoussi', libelle: 'Sidi Bernoussi', ville: 'Casablanca' },
  { slug: 'route-des-facultes', libelle: 'Route des Facultés', ville: 'Casablanca' },
  { slug: 'el-mechouar', libelle: 'El Mechouar', ville: 'Casablanca' },
  { slug: 'casanearshore', libelle: 'Casanearshore', ville: 'Casablanca' },
  { slug: 'agadir-hassan-ii', libelle: 'Agadir', ville: 'Agadir' },
  { slug: 'fes-allal-ben-abdellah', libelle: 'Fès', ville: 'Fès' },
  { slug: 'kenitra', libelle: 'Kénitra', ville: 'Kénitra' },
  { slug: 'laayoune-dcheira', libelle: 'Laâyoune', ville: 'Laâyoune' },
  { slug: 'marrakech-route-de-safi', libelle: 'Marrakech', ville: 'Marrakech' },
  { slug: 'meknes-av-des-far', libelle: 'Meknès', ville: 'Meknès' },
  { slug: 'oujda-zerktouni', libelle: 'Oujda', ville: 'Oujda' },
  { slug: 'rabat-agdal', libelle: 'Rabat', ville: 'Rabat' },
  { slug: 'tanger-my-ismail', libelle: 'Tanger', ville: 'Tanger' },
  { slug: 'temara', libelle: 'Témara', ville: 'Témara' },
  { slug: 'tetouan-av-des-far', libelle: 'Tétouan', ville: 'Tétouan' },
];

/** Siège : comptes de pilotage (rôle direction ou manager), direction-1 à direction-3.
 *  Créés par admin.creer_compte_pilotage() ; même connexion que le terrain. */
export const PILOTAGE: Agence = { slug: 'direction', libelle: 'Direction Animation Auto', ville: 'Casablanca' };

/** Nombre de comptes par agence (décision du 7 déc. 2026). */
export const COMPTES_PAR_AGENCE = 3;
