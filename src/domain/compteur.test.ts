import { describe, expect, it } from 'vitest';
import { estNouvelleSimulation, parJour, parMois, totalPeriode, type Compteurs, type SimulationComptee } from './compteur';

describe('une simulation', () => {
  const p = { prix: 200000, avance: 20000, segment: 'salarie' as const };
  const prec: SimulationComptee = { ...p, jour: '2027-01-04' };
  it('compte la première, puis un nouveau jour', () => {
    expect(estNouvelleSimulation(null, p, prec.jour)).toBe(true);
    expect(estNouvelleSimulation(prec, p, '2027-01-05')).toBe(true);
  });
  it('compte tout de suite un autre prix, une autre avance ou un autre profil', () => {
    expect(estNouvelleSimulation(prec, { ...p, prix: 250000 }, prec.jour)).toBe(true);
    expect(estNouvelleSimulation(prec, { ...p, avance: 0 }, prec.jour)).toBe(true);
    expect(estNouvelleSimulation(prec, { ...p, segment: 'fonctionnaire' }, prec.jour)).toBe(true);
  });
  it('ne recompte pas le même résultat', () => expect(estNouvelleSimulation(prec, { ...p }, prec.jour)).toBe(false));
});

describe('totaux', () => {
  const c: Compteurs = { aujourdhui: '2027-02-10', jours: [
    { jour: '2026-12-31', simulations: 4, pdf: 1 }, { jour: '2027-01-10', simulations: 2, pdf: 0 },
    { jour: '2027-01-11', simulations: 3, pdf: 2 }, { jour: '2027-02-10', simulations: 5, pdf: 6 }] };
  it('période : bornes incluses', () => {
    expect(totalPeriode(c, 30)).toEqual({ simulations: 8, pdf: 8 });
    expect(totalPeriode(c, null)).toEqual({ simulations: 14, pdf: 9 });
  });
  it('jours : zéros compris, finit aujourd’hui', () => {
    const j = parJour(c);
    expect(j).toHaveLength(30);
    expect(j[0].cle).toBe('2027-01-12');
    expect(j.at(-1)).toEqual({ cle: '2027-02-10', simulations: 5, pdf: 6 });
    expect(j[1].simulations).toBe(0);
  });
  it('mois : passe le changement d’année', () => {
    const m = parMois(c);
    expect(m).toHaveLength(12);
    expect(m[0].cle).toBe('2026-03');
    expect(m.slice(-3)).toEqual([{ cle: '2026-12', simulations: 4, pdf: 1 }, { cle: '2027-01', simulations: 5, pdf: 2 }, { cle: '2027-02', simulations: 5, pdf: 6 }]);
  });
});
