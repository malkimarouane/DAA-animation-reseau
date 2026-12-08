// PDF minimal d'une seule page contenant une image JPEG pleine page.
// Les visuels (fiche argumentaire, PLV) sont dessinés sur un canvas avec la
// police Open Sans de l'application, puis enveloppés ici : aucun générateur PDF
// tiers côté client (brief §3).

/** Formats de page en points PDF (1 pt = 1/72 pouce). */
export const A4 = { l: 595.28, h: 841.89 } as const;
export const A5 = { l: 419.53, h: 595.28 } as const;

export function pdfDepuisJpeg(jpeg: Uint8Array, largeurPx: number, hauteurPx: number,
  page: { l: number; h: number } = A4, titre = 'DAR AL AMANE'): Uint8Array {
  const enc = new TextEncoder();
  const morceaux: Uint8Array[] = [];
  const offsets: number[] = [];
  let pos = 0;
  const ecrire = (x: string | Uint8Array) => {
    const b = typeof x === 'string' ? enc.encode(x) : x;
    morceaux.push(b);
    pos += b.length;
  };
  const objet = (n: number, corps: string | (() => void)) => {
    offsets[n] = pos;
    ecrire(`${n} 0 obj\n`);
    if (typeof corps === 'string') ecrire(corps); else corps();
    ecrire('\nendobj\n');
  };
  const f = (x: number) => x.toFixed(2);
  const titrePdf = titre.replace(/[^\x20-\x7e]/g, '').replace(/[()\\]/g, '');
  const contenu = `q ${f(page.l)} 0 0 ${f(page.h)} 0 0 cm /Im1 Do Q`;

  ecrire('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
  objet(1, '<< /Type /Catalog /Pages 2 0 R >>');
  objet(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  objet(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(page.l)} ${f(page.h)}] `
    + '/Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>');
  objet(4, () => {
    ecrire(`<< /Type /XObject /Subtype /Image /Width ${largeurPx} /Height ${hauteurPx} `
      + `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
    ecrire(jpeg);
    ecrire('\nendstream');
  });
  objet(5, `<< /Length ${contenu.length} >>\nstream\n${contenu}\nendstream`);
  objet(6, `<< /Title (${titrePdf}) /Producer (Animation du reseau DAA) >>`);
  const xref = pos;
  ecrire(`xref\n0 7\n0000000000 65535 f \n`);
  for (let n = 1; n <= 6; n++) ecrire(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
  ecrire(`trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const sortie = new Uint8Array(pos);
  let o = 0;
  for (const m of morceaux) { sortie.set(m, o); o += m.length; }
  return sortie;
}
