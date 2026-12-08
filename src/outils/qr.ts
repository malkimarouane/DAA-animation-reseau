// Encodeur QR code (ISO/IEC 18004), écrit ici plutôt qu'importé : aucune
// dépendance tierce non auditée côté client (brief §3). Périmètre volontairement
// réduit : mode octet (UTF-8), correction M, versions 1 à 10 (jusqu'à 213 octets),
// ce qui suffit largement pour une URL.

const EC_M: readonly (readonly [number, number, number, number, number])[] = [
  // [version] = [codewords EC par bloc, blocs groupe 1, données/bloc g1, blocs g2, données/bloc g2]
  [0, 0, 0, 0, 0],
  [10, 1, 16, 0, 0], [16, 1, 28, 0, 0], [26, 1, 44, 0, 0], [18, 2, 32, 0, 0], [24, 2, 43, 0, 0],
  [16, 4, 27, 0, 0], [18, 4, 31, 0, 0], [22, 2, 38, 2, 39], [22, 3, 36, 2, 37], [26, 4, 43, 1, 44],
];
const ALIGNEMENT: readonly (readonly number[])[] = [
  [], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50],
];

// ── Reed-Solomon sur GF(256), polynôme 0x11D ──
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
}
const mul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);

function generateur(degre: number): number[] {
  let g = [1];
  for (let i = 0; i < degre; i++) {
    const n = new Array<number>(g.length + 1).fill(0);
    for (let j = 0; j < g.length; j++) { n[j] ^= g[j]; n[j + 1] ^= mul(g[j], EXP[i]); }
    g = n;
  }
  return g;
}

function reedSolomon(donnees: number[], degre: number): number[] {
  const g = generateur(degre);
  const r = new Array<number>(degre).fill(0);
  for (const d of donnees) {
    const f = d ^ r[0];
    r.shift(); r.push(0);
    for (let j = 0; j < degre; j++) r[j] ^= mul(g[j + 1], f);
  }
  return r;
}

const capacite = (v: number) => { const e = EC_M[v]; return e[1] * e[2] + e[3] * e[4]; };

/** Matrice de modules : true = module sombre. */
export type MatriceQR = boolean[][];

export function encoderQR(texte: string): MatriceQR {
  const octets = Array.from(new TextEncoder().encode(texte));
  let version = 0;
  for (let v = 1; v <= 10; v++) {
    const bitsCompte = v < 10 ? 8 : 16;
    if (4 + bitsCompte + octets.length * 8 <= capacite(v) * 8) { version = v; break; }
  }
  if (!version) throw new Error('Texte trop long pour le QR code (213 octets au plus).');

  // ── flux de bits : mode octet, longueur, données, terminateur, bourrage ──
  const bits: number[] = [];
  const pousser = (val: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  pousser(0b0100, 4);
  pousser(octets.length, version < 10 ? 8 : 16);
  for (const o of octets) pousser(o, 8);
  const total = capacite(version) * 8;
  pousser(0, Math.min(4, total - bits.length));
  while (bits.length % 8) bits.push(0);
  for (let p = 0xec; bits.length < total; p ^= 0xec ^ 0x11) pousser(p, 8);
  const mots: number[] = [];
  for (let i = 0; i < bits.length; i += 8) mots.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));

  // ── blocs, correction d'erreurs, entrelacement ──
  const [ec, b1, d1, b2, d2] = EC_M[version];
  const blocs: number[][] = [];
  let k = 0;
  for (let i = 0; i < b1 + b2; i++) { const n = i < b1 ? d1 : d2; blocs.push(mots.slice(k, k + n)); k += n; }
  const corrections = blocs.map((b) => reedSolomon(b, ec));
  const flux: number[] = [];
  for (let i = 0; i < Math.max(d1, d2); i++) for (const b of blocs) if (i < b.length) flux.push(b[i]);
  for (let i = 0; i < ec; i++) for (const c of corrections) flux.push(c[i]);

  // ── matrice : motifs fonctionnels ──
  const taille = version * 4 + 17;
  const m: boolean[][] = Array.from({ length: taille }, () => new Array<boolean>(taille).fill(false));
  const fonction: boolean[][] = Array.from({ length: taille }, () => new Array<boolean>(taille).fill(false));
  const poser = (x: number, y: number, sombre: boolean) => { m[y][x] = sombre; fonction[y][x] = true; };

  for (let i = 0; i < taille; i++) { poser(6, i, i % 2 === 0); poser(i, 6, i % 2 === 0); }
  const reperes = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy;
      if (x < 0 || y < 0 || x >= taille || y >= taille) continue;
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      poser(x, y, d !== 2 && d !== 4);
    }
  };
  reperes(3, 3); reperes(taille - 4, 3); reperes(3, taille - 4);
  const al = ALIGNEMENT[version];
  for (let i = 0; i < al.length; i++) for (let j = 0; j < al.length; j++) {
    if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      poser(al[i] + dx, al[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }
  const poserFormat = (masque: number) => {
    const donnees = (0b00 << 3) | masque; // niveau M = 00
    let r = donnees;
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const f = ((donnees << 10) | r) ^ 0x5412;
    const bit = (i: number) => ((f >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) poser(8, i, bit(i));
    poser(8, 7, bit(6)); poser(8, 8, bit(7)); poser(7, 8, bit(8));
    for (let i = 9; i < 15; i++) poser(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) poser(taille - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) poser(8, taille - 15 + i, bit(i));
    poser(8, taille - 8, true);
  };
  poserFormat(0); // réserve les zones, réécrit après le choix du masque
  if (version >= 7) {
    let r = version;
    for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
    const v = (version << 12) | r;
    for (let i = 0; i < 18; i++) {
      const b = ((v >>> i) & 1) === 1, a = taille - 11 + (i % 3), c = Math.floor(i / 3);
      poser(a, c, b); poser(c, a, b);
    }
  }

  // ── placement en zigzag des données ──
  let n = 0;
  for (let droite = taille - 1; droite >= 1; droite -= 2) {
    if (droite === 6) droite = 5;
    for (let vert = 0; vert < taille; vert++) for (let j = 0; j < 2; j++) {
      const x = droite - j;
      const montant = ((droite + 1) & 2) === 0;
      const y = montant ? taille - 1 - vert : vert;
      if (!fonction[y][x]) {
        m[y][x] = n < flux.length * 8 && ((flux[n >>> 3] >>> (7 - (n & 7))) & 1) === 1;
        n++;
      }
    }
  }

  // ── masque de pénalité minimale ──
  const MASQUES: ((x: number, y: number) => boolean)[] = [
    (x, y) => (x + y) % 2 === 0, (_x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
  ];
  const appliquer = (k2: number) => {
    for (let y = 0; y < taille; y++) for (let x = 0; x < taille; x++) if (!fonction[y][x] && MASQUES[k2](x, y)) m[y][x] = !m[y][x];
  };
  let meilleur = 0, min = Infinity;
  for (let k2 = 0; k2 < 8; k2++) {
    appliquer(k2); poserFormat(k2);
    const p = penalite(m);
    if (p < min) { min = p; meilleur = k2; }
    appliquer(k2); // XOR : retire le masque
  }
  appliquer(meilleur); poserFormat(meilleur);
  return m;
}

function penalite(m: MatriceQR): number {
  const t = m.length;
  let p = 0, sombres = 0;
  const ligne = (get: (i: number) => boolean) => {
    let run = 1;
    for (let i = 1; i < t; i++) {
      if (get(i) === get(i - 1)) run++;
      else { if (run >= 5) p += run - 2; run = 1; }
    }
    if (run >= 5) p += run - 2;
    // motif 1:1:3:1:1 bordé de 4 clairs
    for (let i = 0; i + 10 < t; i++) {
      const s = [true, false, true, true, true, false, true];
      const okMotif = s.every((v, k) => get(i + k) === v);
      if (okMotif) {
        const avant = [i - 4, i - 3, i - 2, i - 1].every((k) => k < 0 || !get(k));
        const apres = [i + 7, i + 8, i + 9, i + 10].every((k) => k >= t || !get(k));
        if (avant || apres) p += 40;
      }
    }
  };
  for (let y = 0; y < t; y++) ligne((i) => m[y][i]);
  for (let x = 0; x < t; x++) ligne((i) => m[i][x]);
  for (let y = 0; y < t - 1; y++) for (let x = 0; x < t - 1; x++) {
    const c = m[y][x];
    if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) p += 3;
  }
  for (const r of m) for (const c of r) if (c) sombres++;
  p += Math.floor(Math.abs(sombres * 20 - t * t * 10) / (t * t)) * 10;
  return p;
}

/** Chemin SVG des modules sombres (une case = 1 unité), marge de 4 modules incluse. */
export function cheminSvg(m: MatriceQR): { d: string; taille: number } {
  let d = '';
  m.forEach((r, y) => r.forEach((c, x) => { if (c) d += `M${x + 4} ${y + 4}h1v1h-1z`; }));
  return { d, taille: m.length + 8 };
}
