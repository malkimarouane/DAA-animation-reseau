import { describe, expect, it } from 'vitest';
import { CAS_CONTROLE } from './simulateur.cas';
import { echeancier, simuler } from './simulateur';

describe('Simulateur Mourabaha (§8.5)', () => {
  it('formule annuité : 180 000 DH sur 60 mois à 6,2 %', () => {
    const r = simuler({ prix: 220000, apport: 40000, duree: 60, taux: 6.2, easy: false });
    expect(r.capital).toBe(180000);
    // 180000 × i / (1 − (1+i)^−60), i = 0,062/12
    expect(r.mensualite).toBeCloseTo(3496.67, 2);
    expect(r.marge).toBeCloseTo(r.mensualite * 60 - 180000, 6);
  });

  it('Mourabaha Easy : i = 0, mensualité = capital / durée, marge nulle', () => {
    const r = simuler({ prix: 150000, apport: 30000, duree: 48, taux: 6.2, easy: true });
    expect(r.mensualite).toBe(2500);
    expect(r.marge).toBe(0);
  });

  it('taux nul hors Easy : même formule que Easy', () => {
    expect(simuler({ prix: 120000, apport: 0, duree: 60, taux: 0, easy: false }).mensualite).toBe(2000);
  });

  it('apport supérieur au prix : rien à financer', () => {
    const r = simuler({ prix: 100000, apport: 150000, duree: 60, taux: 6.2, easy: false });
    expect(r).toEqual({ capital: 0, mensualite: 0, marge: 0, cout_total: 0 });
  });

  it('saisie vide ou négative : pas de NaN', () => {
    const r = simuler({ prix: Number.NaN, apport: -5, duree: 0, taux: Number.NaN, easy: false });
    expect(Number.isFinite(r.mensualite)).toBe(true);
  });

  it('échéancier : la somme des parts de capital rembourse le capital', () => {
    const p = { prix: 220000, apport: 40000, duree: 60, taux: 6.2, easy: false };
    const e = echeancier(p);
    expect(e).toHaveLength(60);
    expect(e.reduce((s, x) => s + x.capital, 0)).toBeCloseTo(180000, 4);
    expect(e.reduce((s, x) => s + x.marge, 0)).toBeCloseTo(simuler(p).marge, 4);
    expect(e[59].restant).toBe(0);
  });

  it('dix cas de contrôle de la recette (valeurs au centime)', () => {
    expect(CAS_CONTROLE).toHaveLength(10);
    for (const c of CAS_CONTROLE) {
      expect(Math.round(simuler(c).mensualite * 100) / 100).toBe(c.attendu);
    }
  });
});
