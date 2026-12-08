import { describe, expect, it } from 'vitest';
import { pdfDepuisJpeg } from './pdf';

describe('PDF d\'une page (fiche argumentaire, PLV)', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
  const pdf = pdfDepuisJpeg(jpeg, 10, 20, undefined, 'Fiche argumentaire — DAA');
  const texte = new TextDecoder('latin1').decode(pdf);

  it('en-tête et fin de fichier', () => {
    expect(texte.startsWith('%PDF-1.4')).toBe(true);
    expect(texte.trimEnd().endsWith('%%EOF')).toBe(true);
  });

  it('table xref : chaque décalage pointe sur son objet', () => {
    const xref = Number(/startxref\n(\d+)/.exec(texte)![1]);
    expect(texte.slice(xref, xref + 4)).toBe('xref');
    const lignes = texte.slice(xref).split('\n').slice(3, 9);
    lignes.forEach((l, i) => {
      const off = Number(l.slice(0, 10));
      expect(texte.slice(off, off + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`);
    });
  });

  it('image JPEG embarquée intacte, longueur exacte', () => {
    expect(texte).toContain('/Width 10 /Height 20');
    expect(texte).toContain(`/Length ${jpeg.length} >>`);
    const debut = texte.indexOf('stream\n', texte.indexOf('/DCTDecode')) + 7;
    expect(Array.from(pdf.slice(debut, debut + jpeg.length))).toEqual(Array.from(jpeg));
  });
});
