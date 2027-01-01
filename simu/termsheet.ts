// Term sheet remis au client : une page A4 aux couleurs DAR AL AMANE, dessinée sur le
// téléphone (hors connexion compris) et exportée en PDF. Rien n'est envoyé à un serveur.
import { MENTION, termSheet } from '../src/domain/simulateur-vendeur';
import type { ParametresSimulation } from '../src/domain/simulateur';
import { afficherTelephone } from '../src/domain/vendeurs';
import { C, H, L, POLICE, lignes, rectArrondi, versPdf } from '../src/outils/visuels';

/** 2480 × 3508 px : A4 à 300 points par pouce, net au zoom et à l'impression. */
const ECHELLE = 2;
const M = 100; // marge

// textes de la fiche argumentaire (src/domain/outils.ts), raccourcis
/** Le vendeur à rappeler : son intérêt à donner son vrai nom et son vrai numéro. */
export interface Conseiller { nom: string; telephone: string; lieu: string }

const ATOUTS = [
  ['Accord sous 24 heures', 'À compter de l’entrée en relation.'],
  ['Conformité validée', 'Produits validés par le Conseil Supérieur des Ouléma.'],
] as const;

async function dessiner(p: ParametresSimulation, date: Date, conseiller: Conseiller | null): Promise<HTMLCanvasElement> {
  const t = termSheet(p, date);
  const logo = new Image();
  logo.src = '/simu/logo.png';
  await Promise.all([logo.decode(), document.fonts.load(`400 40px ${POLICE}`), document.fonts.load(`700 40px ${POLICE}`)]);
  const cv = document.createElement('canvas');
  cv.width = L * ECHELLE; cv.height = H * ECHELLE;
  const g = cv.getContext('2d');
  if (!g) throw new Error('Dessin impossible sur ce téléphone.');
  g.scale(ECHELLE, ECHELLE);
  g.imageSmoothingQuality = 'high';
  const D = L - M;
  const ecrire = (x: string, px: number, py: number, taille: number, gras: boolean, couleur: string, cote: CanvasTextAlign = 'left') => {
    g.font = `${gras ? 700 : 400} ${taille}px ${POLICE}`; g.fillStyle = couleur; g.textAlign = cote; g.fillText(x, px, py);
  };

  g.fillStyle = '#fff'; g.fillRect(0, 0, L, H);

  // ── en-tête : logo, titre, date ──
  g.fillStyle = C.orange; g.fillRect(0, 0, L, 14);
  const hl = 160, ll = hl * (logo.width / logo.height);
  g.save(); rectArrondi(g, M, 74, ll, hl, 24); g.clip(); g.drawImage(logo, M, 74, ll, hl); g.restore();
  ecrire('DAR AL AMANE · SAHAM BANK', M + ll + 40, 116, 22, true, C.orangeT);
  ecrire('Mourabaha Auto', M + ll + 40, 176, 54, true, C.anthracite);
  ecrire('Term sheet · Simulation de financement', M + ll + 40, 220, 26, false, C.gris);
  ecrire('Établi le', D, 116, 22, false, C.gris, 'right');
  ecrire(t.date, D, 152, 28, true, C.anthracite, 'right');

  // ── chiffre clé ──
  const y1 = 296, h1 = 292;
  g.save();
  rectArrondi(g, M, y1, D - M, h1, 32); g.clip();
  g.fillStyle = C.anthracite; g.fillRect(M, y1, D - M, h1);
  g.fillStyle = 'rgba(233,113,36,.2)'; g.beginPath(); g.arc(D - 40, y1 + 20, 210, 0, Math.PI * 2); g.fill();
  g.restore();
  ecrire('MENSUALITÉ HORS TAKAFUL', M + 52, y1 + 74, 24, true, '#F6B88D');
  ecrire(t.mensualite, M + 52, y1 + 176, 96, true, '#fff');
  const lm = g.measureText(t.mensualite).width;
  ecrire('/ mois', M + 52 + lm + 20, y1 + 176, 34, true, 'rgba(255,255,255,.85)');
  ecrire(`Pendant ${t.duree}  ·  Takaful à inclure : ${t.takaful}`, M + 52, y1 + 240, 28, false, 'rgba(255,255,255,.85)');

  // ── conditions ──
  let y = y1 + h1 + 76;
  ecrire('Conditions indicatives', M, y, 32, true, C.anthracite);
  g.fillStyle = C.orange; g.fillRect(M, y + 18, 64, 5);
  y += 48;
  const hr = 68;
  t.lignes.forEach(([nom, valeur], i) => {
    const fort = nom === 'Montant à financer' || nom.startsWith('Mensualité');
    if (fort) { g.fillStyle = C.vertP; rectArrondi(g, M, y + i * hr + 4, D - M, hr - 8, 12); g.fill(); }
    ecrire(nom, M + 24, y + i * hr + 44, 27, fort, fort ? C.vertF : C.gris);
    ecrire(valeur, D - 24, y + i * hr + 44, 29, true, fort ? C.vertF : C.anthracite, 'right');
    if (i < t.lignes.length - 1) { g.fillStyle = C.trait; g.fillRect(M, y + (i + 1) * hr - 1, D - M, 1.5); }
  });
  y += t.lignes.length * hr + 48;

  // ── atouts ──
  const e = 24, la = (D - M - e * (ATOUTS.length - 1)) / ATOUTS.length, ha = 190;
  ATOUTS.forEach(([titre, texte], i) => {
    const x = M + i * (la + e);
    g.fillStyle = C.sable; rectArrondi(g, x, y, la, ha, 20); g.fill();
    g.fillStyle = C.vert; g.beginPath(); g.arc(x + 44, y + 46, 18, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(x + 36, y + 47); g.lineTo(x + 42, y + 53); g.lineTo(x + 53, y + 40); g.stroke();
    ecrire(titre, x + 26, y + 104, 24, true, C.anthracite);
    g.font = `400 20px ${POLICE}`;
    lignes(g, texte, la - 48).forEach((l, k) => ecrire(l, x + 26, y + 136 + k * 27, 20, false, C.gris));
  });

  // ── pied ──
  g.fillStyle = C.ivoire; g.fillRect(0, H - 210, L, 210);
  g.fillStyle = C.orange; g.fillRect(0, H - 210, L, 5);
  if (conseiller) {
    ecrire('Votre conseiller en showroom', M, H - 158, 20, true, C.gris);
    g.font = `700 29px ${POLICE}`;
    const contact = `${conseiller.nom}  ·  ${afficherTelephone(conseiller.telephone)}`;
    ecrire(contact, M, H - 122, Math.min(29, 29 * (D - M) / g.measureText(contact).width), true, C.anthracite);
    ecrire(lignes(g, conseiller.lieu, 560)[0] ?? '', D, H - 158, 20, false, C.gris, 'right');
  } else {
    ecrire('Pour concrétiser votre projet', M, H - 154, 25, true, C.anthracite);
    ecrire('Adressez-vous à votre conseiller en showroom ou à une agence DAR AL AMANE,', M, H - 116, 22, false, C.anthracite);
  }
  ecrire(conseiller ? 'Ou appelez directement le 2211.' : 'ou appelez directement le 2211.', M, H - 84, 22, true, C.orangeT);
  ecrire(`${MENTION} Offre ferme après étude du dossier.`, M, H - 40, 19, false, C.gris);
  return cv;
}

export async function creerTermSheet(p: ParametresSimulation, date: Date, conseiller: Conseiller | null = null): Promise<{ pdf: File; apercu: string }> {
  const cv = await dessiner(p, date, conseiller);
  const pdf = new File([await versPdf(cv, 'A4', 'Term sheet Mourabaha Auto - DAR AL AMANE')], termSheet(p, date).fichier, { type: 'application/pdf' });
  const mini = document.createElement('canvas');
  mini.width = L * 0.75; mini.height = H * 0.75;
  const g = mini.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(cv, 0, 0, mini.width, mini.height);
  const apercu = mini.toDataURL('image/jpeg', 0.9);
  cv.width = 0; cv.height = 0; // rend la mémoire tout de suite (iPhone)
  return { pdf, apercu };
}
