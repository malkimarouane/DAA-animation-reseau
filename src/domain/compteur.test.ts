import { describe, expect, it } from 'vitest';
import { PAUSE_CLIENT_MS, estNouvelleSimulation, parJour, parMois, totalPeriode, type Compteurs, type SimulationEnCours } from './compteur';

describe('une simulation', () => {
  const T = Date.parse('2027-01-04T10:00:00Z');
  const prec: SimulationEnCours = { prix: 200000, segment: 'fonctionnaire' as SimulationEnCours['segment'], jour: '2027-01-04', derniere: T, pdf: false };
  const p = { prix: prec.prix, segment: prec.segment };
  const autre = { ...p, prix: 250000 };
  it('compte la première, puis un nouveau jour', () => {
    expect(estNouvelleSimulation(null, p, T, '2027-01-04')).toBe(true);
    expect(estNouvelleSimulation(prec, p, T, '2027-01-05')).toBe(true);
  });
  it('ne recompte ni le même client, ni un prix corrigé dans la foulée', () => {
    expect(estNouvelleSimulation(prec, p, T + 2 * PAUSE_CLIENT_MS, prec.jour)).toBe(false);
    expect(estNouvelleSimulation(prec, autre, T + 60000, prec.jour)).toBe(false);
  });
  it('compte un autre montant après la pause ou après le PDF', () => {
    expect(estNouvelleSimulation(prec, autre, T + PAUSE_CLIENT_MS, prec.jour)).toBe(true);
    expect(estNouvelleSimulation({ ...prec, pdf: true }, autre, T + 60000, prec.jour)).toBe(true);
  });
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
