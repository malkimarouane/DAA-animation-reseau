// Visuels imprimables et partageables : fiche argumentaire (A4) et PLV (A5)
// avec QR code. Dessinés sur canvas avec Open Sans et la charte DAR AL AMANE
// (brief §14), puis exportés en PDF (impression) ou en PNG (messagerie).

import { ARGUMENTS, PLV } from '../domain/outils';
import { A4, A5, pdfDepuisJpeg } from './pdf';
import { encoderQR } from './qr';

// Charte v2.0 (brief §14) : orange DAA, vert clair, ivoire, sable.
const C = {
  orange: '#E97124', orangeA: '#BE5410', orangeT: '#AD4C0E', orangeP: '#FCEBDD', anthracite: '#262A2D',
  vert: '#5CA785', vertF: '#2F6E52', vertP: '#E3F0E9', ivoire: '#F0EDDE', sable: '#F5F2EB',
  gris: '#5E6166', trait: '#E2DCC8',
};
const POLICE = '"Open Sans", Arial, sans-serif';
// Pages au format ISO (rapport √2) : 1240 × 1754 px ≈ A4 à 150 ppp, A5 à 210 ppp.
const L = 1240, H = 1754;

async function preparer(): Promise<{ cv: HTMLCanvasElement; g: CanvasRenderingContext2D; logo: HTMLImageElement | null }> {
  await Promise.all([document.fonts.load(`400 40px ${POLICE}`), document.fonts.load(`700 40px ${POLICE}`)]).catch(() => undefined);
  const cv = document.createElement('canvas');
  cv.width = L; cv.height = H;
  const g = cv.getContext('2d');
  if (!g) throw new Error('Dessin impossible sur ce téléphone.');
  const logo = await new Promise<HTMLImageElement | null>((ok) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => ok(null);
    i.src = '/logo.png';
  });
  return { cv, g, logo };
}

function lignes(g: CanvasRenderingContext2D, texte: string, largeur: number): string[] {
  const mots = texte.split(' ');
  const out: string[] = [];
  let l = '';
  for (const m of mots) {
    const essai = l ? `${l} ${m}` : m;
    if (g.measureText(essai).width > largeur && l) { out.push(l); l = m; } else l = essai;
  }
  if (l) out.push(l);
  return out;
}

function rectArrondi(g: CanvasRenderingContext2D, x: number, y: number, l: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, l, h, r);
}

function cartoucheLogo(g: CanvasRenderingContext2D, logo: HTMLImageElement | null, x: number, y: number, t: number) {
  g.fillStyle = '#fff';
  rectArrondi(g, x, y, t, t, t * 0.18);
  g.fill();
  if (logo) {
    const m = t * 0.1, r = logo.width / logo.height;
    const lh = t - 2 * m, lw = lh * r;
    g.drawImage(logo, x + (t - lw) / 2, y + m, lw, lh);
  }
}

/** Fiche argumentaire, une page, six arguments, aucun tarif (prototype). */
export async function dessinerFiche(): Promise<HTMLCanvasElement> {
  const { cv, g, logo } = await preparer();
  g.fillStyle = '#fff'; g.fillRect(0, 0, L, H);
  // bandeau ivoire, filet orange
  g.fillStyle = C.ivoire; g.fillRect(0, 0, L, 300);
  g.fillStyle = C.orange; g.fillRect(0, 300, L, 12);
  if (logo) {
    const t = 168, r = logo.width / logo.height;
    g.save(); rectArrondi(g, 90, 66, t * r, t, 26); g.clip();
    g.drawImage(logo, 90, 66, t * r, t); g.restore();
  }
  g.textBaseline = 'alphabetic';
  g.fillStyle = C.anthracite; g.font = `700 60px ${POLICE}`;
  g.fillText('Mourabaha Auto', 300, 146);
  g.fillStyle = C.orangeT; g.font = `700 26px ${POLICE}`;
  g.fillText('DAR AL AMANE · SAHAM BANK', 302, 194);
  g.fillStyle = C.gris; g.font = `400 28px ${POLICE}`;
  g.fillText('Fiche argumentaire — conseillers commerciaux', 302, 238);

  // arguments : cartes alternées sable / blanc, pastilles vert clair
  let y = 372;
  const x0 = 90, lt = L - 2 * x0;
  ARGUMENTS.forEach(([titre, texte], i) => {
    g.font = `400 30px ${POLICE}`;
    const ls = lignes(g, texte, lt - 160);
    const h = 66 + ls.length * 40 + 26;
    g.fillStyle = i % 2 ? '#fff' : C.sable;
    rectArrondi(g, x0, y, lt, h, 22); g.fill();
    g.strokeStyle = C.trait; g.lineWidth = 2; g.stroke();
    g.fillStyle = C.vert; g.beginPath(); g.arc(x0 + 72, y + 60, 32, 0, Math.PI * 2); g.fill();
    g.fillStyle = C.anthracite; g.font = `700 32px ${POLICE}`; g.textAlign = 'center';
    g.fillText(String(i + 1), x0 + 72, y + 71); g.textAlign = 'left';
    g.fillStyle = C.anthracite; g.font = `700 36px ${POLICE}`;
    g.fillText(titre, x0 + 130, y + 72);
    g.fillStyle = C.gris; g.font = `400 30px ${POLICE}`;
    ls.forEach((l, k) => g.fillText(l, x0 + 130, y + 116 + k * 40));
    y += h + 18;
  });

  // pied
  g.fillStyle = C.orange; g.fillRect(x0, H - 134, 80, 6);
  g.fillStyle = C.gris; g.font = `400 24px ${POLICE}`;
  g.fillText('Document interne — DAR AL AMANE, Saham Bank. Ne comporte aucun tarif.', x0, H - 86);
  g.fillText('Simulation et offre ferme auprès de votre agence DAR AL AMANE.', x0, H - 50);
  return cv;
}

/** PLV de comptoir : accroche, QR code vers le simulateur public. */
export async function dessinerPlv(url: string): Promise<HTMLCanvasElement> {
  const { cv, g, logo } = await preparer();
  g.fillStyle = C.ivoire; g.fillRect(0, 0, L, H);
  // bandeau orange DAA et logo sur cartouche blanc
  g.fillStyle = C.orange; g.fillRect(0, 0, L, 330);
  cartoucheLogo(g, logo, L / 2 - 105, 90, 210);
  g.textAlign = 'center';
  g.fillStyle = C.orangeT; g.font = `700 30px ${POLICE}`;
  g.fillText(PLV.entite.toUpperCase(), L / 2, 470);
  g.fillStyle = C.anthracite; g.font = `700 88px ${POLICE}`;
  g.fillText(PLV.accroche[0], L / 2, 590);
  g.fillStyle = C.orangeT;
  g.fillText(PLV.accroche[1], L / 2, 700);
  g.fillStyle = C.gris; g.font = `400 36px ${POLICE}`;
  PLV.sous_titre.forEach((l, i) => g.fillText(l, L / 2, 790 + i * 52));

  // QR code sur cartouche blanc, liseré vert clair
  const m = encoderQR(url);
  const n = m.length + 8; // marge de 4 modules
  const cote = 500, x = (L - cote) / 2, y = 930, mod = cote / n;
  g.fillStyle = '#fff'; rectArrondi(g, x - 22, y - 22, cote + 44, cote + 44, 34); g.fill();
  g.strokeStyle = C.vert; g.lineWidth = 6; g.stroke();
  g.fillStyle = C.anthracite;
  m.forEach((r, yy) => r.forEach((c, xx) => {
    if (c) g.fillRect(x + (xx + 4) * mod, y + (yy + 4) * mod, Math.ceil(mod), Math.ceil(mod));
  }));
  // appel à l'action : pastille vert foncé, texte blanc (6:1)
  g.font = `700 34px ${POLICE}`;
  const lc = g.measureText(PLV.qr).width + 90, yc = y + cote + 70;
  g.fillStyle = C.vertF; rectArrondi(g, (L - lc) / 2, yc, lc, 84, 42); g.fill();
  g.fillStyle = '#fff'; g.fillText(PLV.qr, L / 2, yc + 54);
  g.fillStyle = C.gris; g.font = `400 24px ${POLICE}`;
  g.fillText('Simulation indicative, hors assurance Takaful et frais de dossier.', L / 2, H - 90);
  g.fillText('Offre ferme après étude du dossier.', L / 2, H - 56);
  g.textAlign = 'left';
  return cv;
}

function blob(cv: HTMLCanvasElement, type: string, qualite?: number): Promise<Blob> {
  return new Promise((ok, ko) => cv.toBlob((b) => (b ? ok(b) : ko(new Error('Export impossible.'))), type, qualite));
}

function telechargerBlob(nom: string, b: Blob) {
  const url = URL.createObjectURL(b);
  const a = document.createElement('a');
  a.href = url; a.download = nom;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function versPdf(cv: HTMLCanvasElement, format: 'A4' | 'A5', titre: string): Promise<Blob> {
  const jpeg = new Uint8Array(await (await blob(cv, 'image/jpeg', 0.92)).arrayBuffer());
  const pdf = pdfDepuisJpeg(jpeg, cv.width, cv.height, format === 'A4' ? A4 : A5, titre);
  return new Blob([pdf.buffer as ArrayBuffer], { type: 'application/pdf' });
}

export async function telechargerPdf(cv: HTMLCanvasElement, nom: string, format: 'A4' | 'A5', titre: string) {
  telechargerBlob(nom, await versPdf(cv, format, titre));
}

/**
 * Partage par la messagerie du téléphone (Web Share avec fichier).
 * Renvoie false si le partage de fichier n'est pas disponible : le fichier est alors téléchargé.
 */
export async function partager(fichier: Blob, nom: string, titre: string, texte: string): Promise<boolean> {
  const f = new File([fichier], nom, { type: fichier.type });
  if (navigator.canShare?.({ files: [f] })) {
    try {
      await navigator.share({ files: [f], title: titre, text: texte });
      return true;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return true; // annulé par l'utilisateur
    }
  }
  telechargerBlob(nom, fichier);
  return false;
}

export const versPng = (cv: HTMLCanvasElement) => blob(cv, 'image/png');
