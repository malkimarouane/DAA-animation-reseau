// Partage vers les personnes cibles (WhatsApp, e-mail, SMS, copie, partage du
// téléphone). Fonctions pures : messages pré-rédigés et liens de partage.
// Règle : aucun message ne porte de matricule, de nom de commercial ni de
// donnée de pilotage. Seuls des contenus publics sortent de l'application.

import {
  MESSAGE_EASY, PARAMETRES_DEFAUT, dh, dureeValide, estSegment, libelleSegment, ligne, type ParametresSimulation,
} from './simulateur';
import { urlSimulateur } from './outils';

export interface Partage {
  /** Titre du partage (objet de l'e-mail, titre de la feuille de partage). */
  titre: string;
  /** Message complet, lien compris. */
  texte: string;
  /** Lien public contenu dans le message. */
  url: string;
}

const PRIX_MAX = 10_000_000;

/**
 * Lien du simulateur public, avec la simulation en cours pré-remplie : type de
 * client, prix, avance et durée. Jamais le taux.
 */
export function urlSimulation(origine: string, p: ParametresSimulation): string {
  const q = new URLSearchParams();
  if (p.offre === 'easy') {
    q.set('offre', 'easy');
  } else {
    q.set('client', p.segment);
    if (Number.isFinite(p.prix) && p.prix > 0) q.set('prix', String(Math.round(p.prix)));
    if (Number.isFinite(p.avance) && p.avance >= 0) q.set('avance', String(Math.round(p.avance)));
    q.set('duree', String(p.duree));
  }
  return `${urlSimulateur(origine)}?${q.toString()}`;
}

/** Lecture d'un lien de simulation partagé (accepte aussi les anciens liens apport= / easy=1). */
export function lireParametresSimulation(recherche: string): ParametresSimulation {
  const q = new URLSearchParams(recherche);
  const nombre = (cles: string[], defaut: number) => {
    const v = cles.map((c) => q.get(c)).find((x) => x !== null);
    if (v === undefined || v === null || v.trim() === '') return defaut;
    const x = Number(v);
    return Number.isFinite(x) && x >= 0 && x <= PRIX_MAX ? Math.round(x) : defaut;
  };
  const client = q.get('client');
  const segment = estSegment(client) ? client : PARAMETRES_DEFAUT.segment;
  const duree = Number(q.get('duree'));
  return {
    offre: q.get('offre') === 'easy' || q.get('easy') === '1' ? 'easy' : 'basique',
    segment,
    prix: nombre(['prix'], PARAMETRES_DEFAUT.prix),
    avance: nombre(['avance', 'apport'], PARAMETRES_DEFAUT.avance),
    duree: Number.isInteger(duree) && duree > 0 ? dureeValide(segment, duree) : dureeValide(segment, PARAMETRES_DEFAUT.duree),
  };
}

export function partageSimulation(origine: string, p: ParametresSimulation): Partage {
  const url = urlSimulation(origine, p);
  const lignes = ['Bonjour,', ''];
  if (p.offre === 'easy') {
    lignes.push(`Mourabaha Easy DAR AL AMANE : conditions ${MESSAGE_EASY.charAt(0).toLowerCase()}${MESSAGE_EASY.slice(1)}`);
  } else {
    const l = ligne(p, p.duree);
    lignes.push('Voici votre simulation Mourabaha Auto DAR AL AMANE :', `• Profil : ${libelleSegment(p.segment)}`);
    if (Number.isFinite(p.prix) && p.prix > 0) lignes.push(`• Prix du véhicule : ${dh(p.prix)} DH`);
    if (Number.isFinite(p.avance) && p.avance > 0) lignes.push(`• Avance : ${dh(p.avance)} DH`);
    lignes.push(`• Durée : ${p.duree} mois`);
    if (l.mensualiteTotale && l.mensualiteTotale > 0) lignes.push(`• Mensualité, Takaful compris : ${dh(l.mensualiteTotale)} DH / mois`);
  }
  lignes.push('', `Refaites le calcul ici : ${url}`, '', 'Simulation indicative, sous réserve d’acceptation du dossier.');
  return { titre: 'Votre simulation Mourabaha Auto — DAR AL AMANE', texte: lignes.join('\n'), url };
}

export function partageSimulateur(origine: string): Partage {
  const url = urlSimulateur(origine);
  return {
    titre: 'Simulateur Mourabaha Auto — DAR AL AMANE',
    texte: `Mourabaha Auto DAR AL AMANE : votre véhicule financé sans intérêt, accord sous 24 heures.\n\nSimulez votre mensualité en 1 minute : ${url}`,
    url,
  };
}

export function partageFiche(origine: string): Partage {
  const url = urlSimulateur(origine);
  return {
    titre: 'Fiche argumentaire Mourabaha Auto — DAR AL AMANE',
    texte: 'Bonjour,\n\nVoici la fiche argumentaire Mourabaha Auto DAR AL AMANE : accord sous 24 heures, conformité validée, '
      + `Mourabaha Easy sur les marques partenaires.\n\nSimulateur pour vos clients : ${url}`,
    url,
  };
}

export function partagePlv(origine: string): Partage {
  const url = urlSimulateur(origine);
  return {
    titre: 'PLV Mourabaha Auto — DAR AL AMANE',
    texte: `Mourabaha Auto — accord sous 24 heures. Simulez votre mensualité : ${url}`,
    url,
  };
}

/** Lien d'accès à l'application, pour les commerciaux et chargés de clientèle. */
export function partageApplication(origine: string): Partage {
  const url = `${origine.replace(/\/$/, '')}/`;
  return {
    titre: 'Application Animation réseau — DAR AL AMANE',
    texte: `Application Animation réseau auto DAR AL AMANE : ${url}\n\nConnexion avec votre agence et votre matricule. `
      + 'Sur le téléphone, « Ajouter à l’écran d’accueil » pour l’utiliser hors connexion.',
    url,
  };
}

export const lienWhatsApp = (texte: string) => `https://wa.me/?text=${encodeURIComponent(texte)}`;
export const lienEmail = (sujet: string, texte: string) =>
  `mailto:?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(texte)}`;
/** « sms:?&body= » est compris par Android et iOS. */
export const lienSms = (texte: string) => `sms:?&body=${encodeURIComponent(texte)}`;
