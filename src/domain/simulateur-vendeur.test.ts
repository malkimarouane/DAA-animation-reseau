import { describe, expect, it } from 'vitest';
import {
  MENTION, ORIGINE_SIMU, estLienDeSimulation, lireLien, origineDiffusee, partageAppliVendeur, simulationValide, termSheet,
} from './simulateur-vendeur';
import { PARAMETRES_DEFAUT, type ParametresSimulation } from './simulateur';

const DATE = new Date(2027, 0, 5);
const p: ParametresSimulation = { offre: 'basique', segment: 'fonctionnaire', prix: 250000, avance: 50000, duree: 84 };
const plat = (x: unknown) => JSON.stringify(x).replace(/\s/g, ' ');

describe('Simulateur des vendeurs', () => {
  it('les liens déjà envoyés aux clients s’ouvrent toujours', () => {
    const q = '?client=fonctionnaire&prix=250000&avance=50000&duree=84';
    expect(lireLien(q)).toEqual(p);
    expect(estLienDeSimulation(q)).toBe(true);
    expect(estLienDeSimulation('')).toBe(false);
  });

  it('jamais de Mourabaha Easy, même avec un lien qui la demande', () => {
    expect(lireLien('?offre=easy').offre).toBe('basique');
    expect(lireLien('?easy=1').offre).toBe('basique');
  });

  it('term sheet : montants du classeur Excel, hors Takaful', () => {
    const t = termSheet(PARAMETRES_DEFAUT, DATE);
    // classeur Excel : mensualité 7 046,59 et Takaful 176,46
    expect(plat(t.lignes)).toContain('["Mensualité hors Takaful","7 047 DH / mois"]');
    expect(plat(t.lignes)).toContain('["Takaful à inclure","176 DH / mois"]');
    expect(plat(termSheet(p, DATE).lignes)).toContain('["Montant à financer","200 000 DH"]');
    expect(t.date).toBe('05/01/2027');
    expect(t.fichier).toBe('DAR-AL-AMANE-Term-sheet-2027-01-05.pdf');
  });

  it('term sheet : ni taux, ni marge, ni prix de revente, ni validité', () => {
    expect(plat(termSheet(p, DATE)) + MENTION).not.toMatch(/taux|marge|revente|%|Easy|valable|vie privée/i);
  });

  it('liens diffusés : jamais une adresse de déploiement', () => {
    expect(origineDiffusee('https://daa-animation-reseau-nugcve307-malki.vercel.app')).toBe(ORIGINE_SIMU);
    expect(origineDiffusee('http://localhost:4300')).toBe(ORIGINE_SIMU);
    expect(origineDiffusee('https://simulateur-dar-al-amane.vercel.app')).toBe('https://simulateur-dar-al-amane.vercel.app');
    expect(partageAppliVendeur(ORIGINE_SIMU).texte).toContain('https://daa-animation-reseau.vercel.app/simu/');
  });

  it('simulation présentable', () => {
    expect(simulationValide(p)).toBe(true);
    expect(simulationValide({ ...p, avance: 250000 })).toBe(false);
    expect(simulationValide({ ...p, prix: 0, avance: 0 })).toBe(false);
  });
});
