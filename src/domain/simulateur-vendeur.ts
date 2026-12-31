// Application « Simulateur DAR AL AMANE » des vendeurs (dossier simu/).
// Mourabaha Basique uniquement. Le calcul vient de simulateur.ts ; ici, seulement
// ce qui est propre à cette application : adresse, réglages, messages.

import { lireParametresSimulation, type Partage } from './partage';
import { dh, libelleSegment, ligne, montantMourabaha, type ParametresSimulation } from './simulateur';

/**
 * Affiche la marge DAA et le prix de revente (qui permet de la déduire).
 * Masqués tant que la direction ne l'a pas demandé : passer à true pour les montrer.
 */
export const AFFICHER_MARGE = false;

export const CHEMIN_SIMU = '/simu/';
export const PRIX_MAXIMUM = 10_000_000;

/** Adresse publique : la seule qui s'ouvre chez tout le monde. */
export const ORIGINE_SIMU = 'https://daa-animation-reseau.vercel.app';

/**
 * Origine des liens et QR codes qui sortent de l'application. Les adresses de
 * déploiement de Vercel demandent une connexion : on ne les diffuse jamais.
 * Un domaine dédié « simulateur-… » se diffuse lui-même.
 */
export const origineDiffusee = (origine: string) => (/^https:\/\/simulateur-[^.]+\.vercel\.app$/.test(origine) ? origine : ORIGINE_SIMU);

export const urlSimu = (origine: string) => `${origine.replace(/\/$/, '')}${CHEMIN_SIMU}`;

/** Un lien reçu d'un vendeur porte une simulation ; le QR code n'en porte pas. */
export const estLienDeSimulation = (recherche: string) => new URLSearchParams(recherche).has('prix');

export function lireLien(recherche: string): ParametresSimulation {
  return { ...lireParametresSimulation(recherche), offre: 'basique' };
}

/** Mention sous le résultat et sur le term sheet. Sans date de validité, à la demande de la direction. */
export const MENTION = 'Simulation indicative, sous réserve d’acceptation du dossier.';

/** Une simulation est présentable si elle finance un montant positif. */
export const simulationValide = (p: ParametresSimulation) => p.prix > 0 && p.avance >= 0 && p.avance < p.prix;

/** Contenu du term sheet remis au client. Ni taux, ni marge, ni prix de revente. */
export function termSheet(p: ParametresSimulation, date: Date) {
  const l = ligne(p, p.duree);
  const jj = String(date.getDate()).padStart(2, '0'), mm = String(date.getMonth() + 1).padStart(2, '0');
  const mensualite = `${dh(l.mensualite ?? 0)} DH`;
  const takaful = `${dh(l.takaful ?? 0)} DH / mois`;
  return {
    fichier: `DAR-AL-AMANE-Term-sheet-${date.getFullYear()}-${mm}-${jj}.pdf`,
    date: `${jj}/${mm}/${date.getFullYear()}`,
    mensualite,
    duree: `${p.duree} mois`,
    takaful,
    lignes: [
      ['Produit', 'Mourabaha Auto'],
      ['Profil du client', libelleSegment(p.segment)],
      ['Prix du véhicule', `${dh(p.prix)} DH`],
      ['Avance', `${dh(p.avance)} DH`],
      ['Montant à financer', `${dh(montantMourabaha(p))} DH`],
      ['Durée', `${p.duree} mois`],
      ['Mensualité hors Takaful', `${mensualite} / mois`],
      ['Takaful à inclure', takaful],
    ] as readonly (readonly [string, string])[],
  };
}

export function partageAppliVendeur(origine: string): Partage {
  const url = urlSimu(origine);
  return {
    titre: 'Simulateur DAR AL AMANE',
    texte: `Le simulateur Mourabaha Auto DAR AL AMANE sur votre téléphone : ${url}\n\nOuvrez le lien puis touchez « Installer ». Sans compte ni mot de passe.`,
    url,
  };
}
