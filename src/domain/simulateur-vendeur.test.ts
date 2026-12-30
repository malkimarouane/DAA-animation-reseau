import { describe, expect, it } from 'vitest';
import {
  estLienDeSimulation, lireLien, mention, partageAppliVendeur, partageClient, simulationValide, urlSimulationVendeur,
} from './simulateur-vendeur';
import { PARAMETRES_DEFAUT, type ParametresSimulation } from './simulateur';

const O = 'https://exemple.ma';
const AVANT = new Date(2026, 11, 31, 23, 59);
const APRES = new Date(2027, 0, 1, 0, 1);
const p: ParametresSimulation = { offre: 'basique', segment: 'fonctionnaire', prix: 250000, avance: 50000, duree: 84 };

describe('Simulateur des vendeurs', () => {
  it('le lien envoyé au client restitue la même simulation', () => {
    const u = new URL(urlSimulationVendeur(O, p));
    expect(u.pathname).toBe('/simu/');
    expect(lireLien(u.search)).toEqual(p);
    expect(estLienDeSimulation(u.search)).toBe(true);
    expect(estLienDeSimulation('')).toBe(false);
  });

  it('jamais de Mourabaha Easy, même avec un lien qui la demande', () => {
    expect(lireLien('?offre=easy').offre).toBe('basique');
    expect(lireLien('?easy=1').offre).toBe('basique');
  });

  it('message au client : mensualité, ni taux ni marge', () => {
    const t = partageClient(O, PARAMETRES_DEFAUT, AVANT).texte.replace(/\s/g, ' '); // espaces insécables
    expect(t).toContain('7 223 DH / mois'); // classeur Excel : 7 223,05
    expect(t).not.toMatch(/taux|marge|revente|%|Easy/i);
    expect(partageAppliVendeur(O).texte).toContain('https://exemple.ma/simu/');
  });

  it('la date de validité disparaît une fois échue', () => {
    expect(mention(AVANT)).toContain('31 décembre 2026');
    expect(mention(APRES)).not.toMatch(/202\d/);
    expect(partageClient(O, p, APRES).texte).not.toContain('31 décembre');
  });

  it('simulation présentable', () => {
    expect(simulationValide(p)).toBe(true);
    expect(simulationValide({ ...p, avance: 250000 })).toBe(false);
    expect(simulationValide({ ...p, prix: 0, avance: 0 })).toBe(false);
  });
});
