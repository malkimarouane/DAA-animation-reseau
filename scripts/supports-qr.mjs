// Supports imprimés du simulateur des vendeurs : affichette A5 et planche A4 de 10 cartes de poche.
//   node scripts/supports-qr.mjs <origine> <dossier de sortie>
//   ex. node scripts/supports-qr.mjs https://daa-animation-reseau.vercel.app ./supports
// Node 22.18+ (lit qr.ts directement) et Playwright, à installer hors du projet : npm i -g playwright
// puis NODE_PATH=$(npm root -g). Relancer le script si l'adresse change.
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { cheminSvg, encoderQR } from '../src/outils/qr.ts';

const { chromium } = createRequire(import.meta.url)('playwright');
const [origine, sortie] = process.argv.slice(2);
if (!origine?.startsWith('https://') || !sortie) {
  console.error('Usage : node scripts/supports-qr.mjs https://adresse dossier-de-sortie');
  process.exit(1);
}
const url = `${origine.replace(/\/$/, '')}/simu/`;
const adresse = url.replace('https://', '').replace(/\/$/, '');
const racine = new URL('..', import.meta.url);
const b64 = (f) => readFileSync(new URL(f, racine)).toString('base64');
const logo = `data:image/png;base64,${b64('public/logo.png')}`;
const police = (g) => `@font-face{font-family:OS;font-weight:${g};src:url(data:font/woff2;base64,${b64(`node_modules/@fontsource/open-sans/files/open-sans-latin-${g}-normal.woff2`)})}`;
const { d, taille } = cheminSvg(encoderQR(url));
const qr = `<svg class="qr" viewBox="0 0 ${taille} ${taille}" shape-rendering="crispEdges"><rect width="${taille}" height="${taille}" fill="#fff"/><path d="${d}" fill="#262A2D"/></svg>`;

const base = `${police(400)}${police(700)}*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact}
body{font-family:OS,Arial,sans-serif;color:#262A2D}`;

const affichette = `<style>@page{size:148mm 210mm;margin:0}${base}
.p{width:148mm;height:210mm;background:#F0EDDE;display:flex;flex-direction:column;align-items:center;text-align:center;overflow:hidden}
.h{background:#E97124;width:100%;height:36mm;display:flex;align-items:center;justify-content:center}.h img{height:28mm;background:#fff;border-radius:4mm;padding:1.6mm}
h1{font-size:23pt;line-height:1.22;margin-top:10mm;letter-spacing:-.3pt}h1 em{font-style:normal;color:#AD4C0E}
.s{font-size:11.5pt;color:#5E6166;margin-top:2.5mm}
.qr{width:62mm;height:62mm;background:#fff;border:.7mm solid #5CA785;border-radius:5mm;padding:2mm;margin-top:6mm}
ol{list-style:none;display:grid;grid-template-columns:repeat(3,1fr);gap:4mm;width:128mm;margin-top:7mm}
li{font-size:10pt;line-height:1.35}li b{display:flex;width:8mm;height:8mm;border-radius:50%;background:#2F6E52;color:#fff;align-items:center;justify-content:center;margin:0 auto 2mm;font-size:11pt}
.f{margin-top:auto;margin-bottom:7mm;font-size:9pt;color:#5E6166;line-height:1.5}.f b{color:#262A2D}</style>
<div class="p"><div class="h"><img src="${logo}"></div>
<h1>Le simulateur Mourabaha Auto,<br><em>sur votre téléphone</em></h1>
<div class="s">Pour les vendeurs du showroom : <br>la mensualité de votre client en quelques secondes.</div>
${qr}
<ol><li><b>1</b>Scannez avec l’appareil photo</li><li><b>2</b>Touchez « Installer » et suivez le guide</li><li><b>3</b>Ouvrez-le depuis l’écran d’accueil</li></ol>
<div class="f"><b>Sans compte. Utilisable sans réseau après la première ouverture.</b><br>${adresse}</div></div>`;

const carte = `<div class="c"><div class="g"><img src="${logo}"><h2>Simulateur<br>Mourabaha Auto</h2><p>Scannez, touchez « Installer » :<br>la mensualité de votre client,<br>sur votre téléphone.</p></div>${qr}<div class="a">${adresse}</div></div>`;
const cartes = `<style>@page{size:210mm 297mm;margin:0}${base}
.p{width:210mm;height:297mm;padding:11mm 20mm;display:grid;grid-template-columns:85mm 85mm;grid-auto-rows:55mm}
.c{width:85mm;height:55mm;border:.2mm dashed #B8B2A0;background:#fff;position:relative;overflow:hidden;padding:5mm 5mm 0;border-top:0;border-left:0}
.c:before{content:"";position:absolute;left:0;top:0;bottom:0;width:2mm;background:#E97124}
.g{width:42mm;padding-left:1mm}.g img{height:12mm;display:block}h2{font-size:11.5pt;line-height:1.2;margin-top:2.5mm}.g p{font-size:7.4pt;line-height:1.4;color:#5E6166;margin-top:1.5mm}
.qr{position:absolute;right:4mm;top:6mm;width:33mm;height:33mm;border:.4mm solid #5CA785;border-radius:2.5mm;padding:.5mm}
.a{position:absolute;left:6mm;right:4mm;bottom:3.5mm;font-size:7pt;font-weight:700;color:#2F6E52}
.p{border:0}.c:nth-child(-n+2){border-top:.2mm dashed #B8B2A0}.c:nth-child(odd){border-left:.2mm dashed #B8B2A0}</style><div class="p">${carte.repeat(10)}</div>`;

mkdirSync(sortie, { recursive: true });
const nav = await chromium.launch();
const page = await nav.newPage();
for (const [nom, html] of [['affichette-A5-simulateur', affichette], ['cartes-de-poche-A4-simulateur', cartes]]) {
  await page.setContent(`<!DOCTYPE html><html lang="fr"><meta charset="utf-8"><title>Simulateur DAR AL AMANE</title><body>${html}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: join(sortie, `${nom}.pdf`), preferCSSPageSize: true, printBackground: true });
}
await nav.close();
console.log(`Supports créés pour ${url}`);
