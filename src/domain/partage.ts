// Partage vers les personnes cibles (WhatsApp, e-mail, SMS, copie, partage du
// téléphone). Fonctions pures : messages pré-rédigés et liens de partage.
// Règle : aucun message ne porte de matricule, de nom de commercial ni de
// donnée de pilotage. Seuls des contenus publics sortent de l'application.

import { DUREES, PARAMETRES_DEFAUT, TAUX_DEFAUT, dh, simuler, type ParametresSimulation } from './simulateur';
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

/** Lien du simulateur public, avec les montants de la simulation en cours pré-remplis. */
export function urlSimulation(origine: string, p: ParametresSimulation): string {
  const q = new URLSearchParams();
  if (Number.isFinite(p.prix) && p.prix > 0) q.set('prix', String(Math.round(p.prix)));
  if (Number.isFinite(p.apport) && p.apport >= 0) q.set('apport', String(Math.round(p.apport)));
  q.set('duree', String(p.duree));
  if (p.easy) q.set('easy', '1');
  return `${urlSimulateur(origine)}?${q.toString()}`;
}

/**
 * Lecture des paramètres d'un lien de simulation partagé. Le taux n'est jamais
 * repris du lien : la page publique affiche toujours le taux indicatif.
 */
export function lireParametresSimulation(recherche: string): ParametresSimulation {
  const q = new URLSearchParams(recherche);
  const nombre = (cle: string, defaut: number) => {
    const v = q.get(cle);
    if (v === null || v.trim() === '') return defaut;
    const x = Number(v);
    return Number.isFinite(x) && x >= 0 && x <= PRIX_MAX ? Math.round(x) : defaut;
  };
  const duree = Number(q.get('duree'));
  return {
    prix: nombre('prix', PARAMETRES_DEFAUT.prix),
    apport: nombre('apport', PARAMETRES_DEFAUT.apport),
    duree: (DUREES as readonly number[]).includes(duree) ? duree : PARAMETRES_DEFAUT.duree,
    taux: TAUX_DEFAUT,
    easy: q.get('easy') === '1',
  };
}

/** La mensualité n'est citée que si le lien public affichera le même chiffre. */
export const mensualiteReproductible = (p: ParametresSimulation) => p.easy || p.taux === TAUX_DEFAUT;

export function partageSimulation(origine: string, p: ParametresSimulation): Partage {
  const url = urlSimulation(origine, p);
  const r = simuler(p);
  const lignes = ['Bonjour,', '', 'Voici votre simulation Mourabaha Auto DAR AL AMANE :'];
  if (Number.isFinite(p.prix) && p.prix > 0) lignes.push(`• Véhicule : ${dh(p.prix)} DH`);
  if (Number.isFinite(p.apport) && p.apport > 0) lignes.push(`• Apport : ${dh(p.apport)} DH`);
  lignes.push(`• Durée : ${p.duree} mois${p.easy ? ' (Mourabaha Easy, sans surcoût)' : ''}`);
  if (mensualiteReproductible(p) && r.mensualite > 0) lignes.push(`• Mensualité indicative : ${dh(r.mensualite)} DH / mois`);
  lignes.push('', `Refaites le calcul ici : ${url}`, '',
    'Simulation indicative, hors assurance Takaful et frais de dossier. Accord sous 24 heures.');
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
