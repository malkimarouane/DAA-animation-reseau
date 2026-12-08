// Types du modèle. À remplacer par les types générés (`npm run types:supabase`)
// une fois le projet Supabase créé ; les types ci-dessous en sont le miroir.

export type Ville = 'Casablanca' | 'Rabat' | 'Tanger' | 'Salé' | 'Témara' | 'Kénitra' | 'Tétouan' | 'Fès'
  | 'Meknès' | 'Oujda' | 'Marrakech' | 'Agadir' | 'Laâyoune' | 'Autre';
export type Financeur = 'DAA' | 'Captive' | 'Concurrent' | 'Aucun';
export type Role = 'commercial' | 'animateur' | 'manager' | 'direction';

export interface Showroom {
  id: string;
  code: string;
  marque: string;
  zone: string;
  /** Nom du point de vente (concession, succursale…) ; absent du référentiel de démonstration. */
  point_de_vente?: string | null;
  adresse?: string | null;
  ville: Ville;
  groupe: string | null;
  lat: number | null;
  lng: number | null;
  anime: boolean;
  financeur: Financeur;
  actif: boolean;
}

export interface Contact {
  id: string | null;
  showroom_id: string;
  nom: string;
  fonction: string;
}

export interface Profil {
  user_id: string;
  nom: string;
  agence: string;
  role: Role;
  /** Ville de l'agence : ses points de vente passent en tête de liste. */
  ville?: string | null;
}

export type NumeroGeste = 1 | 2 | 3 | 4 | 5;

export interface ContactRetenu {
  contact_id?: string;
  nom: string;
  fonction: string;
}

export interface Supports {
  carte: boolean;
  fiche: boolean;
  plv: boolean;
}

/** Saisie en cours d'un geste, côté téléphone. */
export interface EtatGestes {
  g1: { contacts: ContactRetenu[] };
  g2: { supports: Supports };
  g3: { demos: number; modele: string };
  g4: { contenu: string; attentes: string[] };
  g5: { dans_jours: 14 | 30 | 45 | null };
}

export type Traitement =
  | { statut: 'a_faire' }
  | { statut: 'realise' }
  | { statut: 'non_realisable'; motif: string };

export interface VisiteEnCours {
  id: string;
  showroom_id: string;
  debut_at: string; // ISO
  saisie: EtatGestes;
  traitements: Record<NumeroGeste, Traitement>;
  presence: Presence | null;
}

export type StatutPresence = 'present' | 'hors_perimetre' | 'non_verifiable';
export type MotifPresence = 'precision_insuffisante' | 'coordonnees_absentes' | 'refus' | 'indisponible';

/** Position mesurée sur place, proposée comme position d'un point de vente sans coordonnées. */
export interface PositionProposee { lat: number; lng: number; precision_m: number; at: string }

/** Résultat du contrôle de présence (RM-05 révisée, 100 m). */
export interface Presence {
  presence_geo: boolean;
  distance_m: number | null;
  statut?: StatutPresence;
  precision_m?: number | null;
  /** heure de la mesure GPS (ISO) */
  presence_at?: string | null;
  motif?: MotifPresence | null;
  position_proposee?: PositionProposee | null;
}

/** Geste tel qu'envoyé au serveur (table visite_gestes). */
export interface GestePayload {
  geste: NumeroGeste;
  realise: boolean;
  motif_echec: string | null;
  payload: Record<string, unknown>;
}

/** Visite clôturée, prête à synchroniser (argument de enregistrer_visite). */
export interface VisiteCloturee {
  id: string;
  showroom_id: string;
  debut_at: string;
  fin_at: string;
  motif: 'signature' | 'animation' | 'evenement';
  conforme: boolean;
  presence_geo: boolean;
  distance_m: number | null;
  presence_statut?: StatutPresence | null;
  presence_at?: string | null;
  precision_m?: number | null;
  presence_motif?: MotifPresence | null;
  position_proposee?: PositionProposee | null;
  gestes: GestePayload[];
}

export type StatutSync = 'pending' | 'synced' | 'erreur';

/** Visite telle que conservée sur le téléphone. */
export interface VisiteLocale extends VisiteCloturee {
  user_id: string;
  sync_status: StatutSync;
  erreur?: string;
  tentatives: number;
}
