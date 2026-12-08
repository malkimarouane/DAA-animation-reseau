import { describe, expect, it } from 'vitest';
import jsQR from 'jsqr';
import { encoderQR } from './qr';

/** Rend la matrice en image RGBA (marge 4 modules, 4 px par module) et la relit avec jsQR. */
function relire(texte: string): string | null {
  const m = encoderQR(texte);
  const px = 4, n = (m.length + 8) * px;
  const img = new Uint8ClampedArray(n * n * 4).fill(255);
  m.forEach((r, y) => r.forEach((c, x) => {
    if (!c) return;
    for (let dy = 0; dy < px; dy++) for (let dx = 0; dx < px; dx++) {
      const i = (((y + 4) * px + dy) * n + (x + 4) * px + dx) * 4;
      img[i] = img[i + 1] = img[i + 2] = 0;
    }
  }));
  return jsQR(img, n, n)?.data ?? null;
}

describe('QR code (lot 3, PLV)', () => {
  const textes = [
    'https://daa-animation-reseau.vercel.app/simulateur',
    'https://daa-animation-reseau.vercel.app/simulateur?pdv=CAS-012',
    'A',
    'Mourabaha Auto — accord sous 24 heures, DAR AL AMANE',
    'x'.repeat(120),
    'https://exemple.ma/' + 'a'.repeat(190),
  ];
  for (const t of textes) {
    it(`se relit : ${t.slice(0, 40)}… (${t.length} car.)`, () => {
      expect(relire(t)).toBe(t);
    });
  }
  it('version adaptée à la longueur', () => {
    expect(encoderQR('A').length).toBe(21);
    expect(encoderQR('https://daa-animation-reseau.vercel.app/simulateur').length).toBe(33); // version 4
  });
  it('refuse un texte trop long', () => {
    expect(() => encoderQR('x'.repeat(300))).toThrow();
  });
});
