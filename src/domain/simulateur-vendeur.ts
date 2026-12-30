// Application « Simulateur DAR AL AMANE » des vendeurs (dossier simu/).
// Mourabaha Basique uniquement. Le calcul vient de simulateur.ts ; ici, seulement
// ce qui est propre à cette application : adresse, réglages, messages.

import { lireParametresSimulation, type Partage } from './partage';
import { VALIDITE_FIN, VALIDITE_OFFRE, dh, libelleSegment, ligne, type ParametresSimulation } from './simulateur';

/**
 * Affiche la marge DAA et le prix de revente (qui permet de la déduire).
 * Masqués tant que la direction ne l'a pas demandé : passer à true pour les montrer.
 */
export const AFFICHER_MARGE = false;

export const CHEMIN_SIMU = '/simu/';
export const PRIX_MAXIMUM = 10_000_000;

export const urlSimu = (origine: string) => `${origine.replace(/\/$/, '')}${CHEMIN_SIMU}`;

/** Un lien reçu d'un vendeur porte une simulation ; le QR code n'en porte pas. */
export const estLienDeSimulation = (recherche: string) => new URLSearchParams(recherche).has('prix');

export function lireLien(recherche: string): ParametresSimulation {
  return { ...lireParametresSimulation(recherche), offre: 'basique' };
}

/** Lien vers la simulation en cours. Jamais le taux. */
export function urlSimulationVendeur(origine: string, p: ParametresSimulation): string {
  const q = new URLSearchParams({
    client: p.segment, prix: String(Math.round(p.prix)), avance: String(Math.round(p.avance)), duree: String(p.duree),
  });
  return `${urlSimu(origine)}?${q.toString()}`;
}

/** Date du téléphone, AAAA-MM-JJ. */
const jour = (d: Date) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');

/**
 * Mention sous le résultat et dans le message au client. Une fois la date de
 * validité passée, l'application n'annonce plus une offre échue.
 */
export function mention(maintenant: Date): string {
  return jour(maintenant) <= VALIDITE_FIN
    ? `Simulation indicative. Offre valable jusqu’au ${VALIDITE_OFFRE}, sous réserve d’acceptation du dossier.`
    : 'Simulation indicative. Conditions à confirmer avec DAR AL AMANE, sous réserve d’acceptation du dossier.';
}

/** Une simulation est présentable si elle finance un montant positif. */
export const simulationValide = (p: ParametresSimulation) => p.prix > 0 && p.avance >= 0 && p.avance < p.prix;

export function partageClient(origine: string, p: ParametresSimulation, maintenant: Date): Partage {
  const url = urlSimulationVendeur(origine, p);
  const l = ligne(p, p.duree);
  const texte = [
    'Bonjour,', '',
    'Voici votre simulation Mourabaha Auto DAR AL AMANE :',
    `• Profil : ${libelleSegment(p.segment)}`,
    `• Prix du véhicule : ${dh(p.prix)} DH`,
    ...(p.avance > 0 ? [`• Avance : ${dh(p.avance)} DH`] : []),
    `• Durée : ${p.duree} mois`,
    `• Mensualité, Takaful compris : ${dh(l.mensualiteTotale ?? 0)} DH / mois`,
    '', `Retrouvez votre simulation ici : ${url}`, '', mention(maintenant),
  ].join('\n');
  return { titre: 'Votre simulation Mourabaha Auto — DAR AL AMANE', texte, url };
}

export function partageAppliVendeur(origine: string): Partage {
  const url = urlSimu(origine);
  return {
    titre: 'Simulateur DAR AL AMANE',
    texte: `Le simulateur Mourabaha Auto DAR AL AMANE sur votre téléphone : ${url}\n\nOuvrez le lien puis touchez « Installer ». Sans compte ni mot de passe.`,
    url,
  };
}
