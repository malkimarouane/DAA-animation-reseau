// Contenus des outils d'animation (brief §8.5). Le prototype fait foi pour les
// textes. Libellés à valider par la Conformité avant la mise en production (§10.3).

export const ARGUMENTS: readonly (readonly [string, string])[] = [
  ['Un accord sous 24 heures', 'L’engagement de service opposable dès l’entrée en relation, et un déblocage sous 48 heures.'],
  ['Une conformité validée', 'Produits validés par le Conseil Supérieur des Ouléma. Ni intérêt, ni pénalité de retard capitalisée.'],
  ['Mourabaha Easy', 'Sur les marques partenaires, une Mourabaha sans surcoût par rapport au prix affiché en showroom.'],
  ['Un réseau dédié', 'Des agences DAR AL AMANE spécialisées, et non un guichet partagé — le dossier ne se perd pas.'],
  ['Un simulateur en showroom', 'Le conseiller calcule la mensualité devant le client, sans quitter le plateau.'],
  ['Un interlocuteur nommé', 'Un animateur affecté au point de vente, avec une fréquence de passage annoncée.'],
];

export const PLV = {
  entite: 'DAR AL AMANE · Saham Bank',
  accroche: ['Votre véhicule,', 'financé sans intérêt'],
  sous_titre: ['Mourabaha Auto — accord sous 24 heures.', 'Demandez votre simulation à votre conseiller.'],
  qr: 'Scannez pour simuler votre mensualité',
} as const;

/** Adresse publique du simulateur, encodée dans le QR code de la PLV. */
export function urlSimulateur(origine: string, codePdv?: string | null): string {
  const u = `${origine.replace(/\/$/, '')}/simulateur`;
  return codePdv ? `${u}?pdv=${encodeURIComponent(codePdv)}` : u;
}
