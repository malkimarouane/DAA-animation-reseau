import { describe, expect, it } from 'vitest';
import {
  MENTION, estLienDeSimulation, lireLien, partageAppliVendeur, partageClient, simulationValide, urlSimulationVendeur,
} from './simulateur-vendeur';
import { PARAMETRES_DEFAUT, type ParametresSimulation } from './simulateur';

const O = 'https://exemple.ma';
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
    const t = partageClient(O, PARAMETRES_DEFAUT).texte.replace(/\s/g, ' '); // espaces insécables
    // classeur Excel : mensualité 7 046,59 et Takaful 176,46
    expect(t).toContain('Mensualité hors Takaful : 7 047 DH / mois');
    expect(t).toContain('Takaful à inclure : 176 DH / mois');
    expect(t).not.toMatch(/taux|marge|revente|%|Easy/i);
    expect(partageAppliVendeur(O).texte).toContain('https://exemple.ma/simu/');
  });

  it('aucune date de validité', () => {
    expect(partageClient(O, p).texte).not.toMatch(/202\d|valable/);
    expect(partageClient(O, p).texte).toContain(MENTION);
  });

  it('« Professionnel » sans « vie privée », calcul inchangé', () => {
    const t = partageClient(O, { ...PARAMETRES_DEFAUT, segment: 'professionnel' }).texte.replace(/\s/g, ' ');
    expect(t).toContain('Profil : Professionnel •');
    expect(t).toContain('7 047 DH / mois');
  });

  it('montant à financer dans le message, seulement avec une avance', () => {
    expect(partageClient(O, p).texte.replace(/\s/g, ' ')).toContain('Montant à financer : 200 000 DH');
    expect(partageClient(O, PARAMETRES_DEFAUT).texte).not.toContain('Montant à financer');
  });

  it('simulation présentable', () => {
    expect(simulationValide(p)).toBe(true);
    expect(simulationValide({ ...p, avance: 250000 })).toBe(false);
    expect(simulationValide({ ...p, prix: 0, avance: 0 })).toBe(false);
  });
});
