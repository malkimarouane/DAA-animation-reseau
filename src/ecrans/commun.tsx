import type { Showroom } from '../domain/types';
import { joursDepuis, SEUIL_COUVERTURE_J } from '../domain/reseau';
import type { Reseau } from '../lib/donnees';

/** « Marque — quartier » ; à défaut de quartier connu, le nom du point de vente. */
export const nomShowroom = (s: Showroom) => {
  const lieu = s.zone && s.zone !== '—' ? s.zone : s.point_de_vente;
  return lieu ? `${s.marque} — ${lieu}` : s.marque;
};
/** Villes du bassin d'une agence : Rabat et Témara partagent Rabat-Salé. */
export function bassin(ville: string | null | undefined): string[] {
  if (!ville) return [];
  if (ville === 'Rabat' || ville === 'Témara' || ville === 'Salé') return ['Rabat', 'Salé', 'Témara'];
  return [ville];
}

export const groupeAffiche = (s: Showroom) => s.groupe ?? 'Indépendant';

export function mmss(secondes: number): string {
  return `${Math.floor(secondes / 60)}:${String(secondes % 60).padStart(2, '0')}`;
}

export const dateFR = (d: string | Date) =>
  new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Africa/Casablanca' });
export const heureFR = (d: string | Date) =>
  new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Casablanca' });

export const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`;

/** Ancienneté du dernier passage, null si jamais visité. */
export function anciennete(reseau: Reseau, s: Showroom): number | null {
  return joursDepuis(reseau.dernierPassage(s.id));
}

export function enRetard(j: number | null): boolean {
  return j === null || j > SEUIL_COUVERTURE_J;
}

/** Bandeau discret tant que des visites attendent le réseau (§4.4). */
export function BandeauSync({ reseau }: { reseau: Reseau }) {
  if (reseau.enErreur) {
    return (
      <div className="sync err">
        <span><b>{pluriel(reseau.enErreur, 'visite refusée', 'visites refusées')}</b> par le serveur. Conservée{reseau.enErreur > 1 ? 's' : ''} sur le téléphone.</span>
        <button onClick={() => void reseau.synchroniserMaintenant()}>Réessayer</button>
      </div>
    );
  }
  if (!reseau.enAttente) return null;
  return (
    <div className="sync">
      <span>
        <b>{pluriel(reseau.enAttente, 'visite')} en attente</b>
        {reseau.enLigne ? (reseau.synchronisation ? ' — envoi en cours…' : '') : ' — envoi au retour du réseau'}
      </span>
      {reseau.enLigne && !reseau.synchronisation && <button onClick={() => void reseau.synchroniserMaintenant()}>Envoyer</button>}
    </div>
  );
}
