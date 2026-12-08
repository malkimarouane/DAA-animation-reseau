import { describe, expect, it } from 'vitest';
import { CAS_EXCEL } from './simulateur.cas';
import * as sim from './simulateur';
import { DUREES, PARAMETRES_DEFAUT, dureeValide, dureesEligibles, grille, ligne, montantMourabaha } from './simulateur';

const c2 = (x: number | undefined) => Math.round((x ?? Number.NaN) * 100) / 100;

describe('Simulateur segmenté (classeur SIMULATEUR AUTO BON.xlsx)', () => {
  it('cas par défaut du classeur : Salarié et Retraité, 350 000 DH, 60 mois', () => {
    const l = ligne(PARAMETRES_DEFAUT, 60);
    // valeurs enregistrées dans le classeur reçu (D26, F26, H26, J26, L26)
    expect(l.mensualite).toBeCloseTo(7046.593271274445, 8);
    expect(l.takaful).toBeCloseTo(176.45833333333334, 10);
    expect(l.mensualiteTotale).toBeCloseTo(7223.051604607778, 8);
    expect(l.prixRevente).toBeCloseTo(422795.59627646673, 6);
    expect(l.marge).toBeCloseTo(72795.59627646673, 6);
  });

  it('dix cas de contrôle, toutes durées : identiques à l’Excel au centime', () => {
    expect(CAS_EXCEL).toHaveLength(10);
    for (const c of CAS_EXCEL) {
      const p = { ...PARAMETRES_DEFAUT, segment: c.segment, prix: c.prix, avance: c.avance };
      expect(montantMourabaha(p)).toBe(c.montant);
      const g = grille(p);
      for (const [duree, mens, tak, tot, rev, marge] of c.grille) {
        const l = g.find((x) => x.duree === duree)!;
        expect(l.eligible).toBe(true);
        expect([c2(l.mensualite), c2(l.takaful), c2(l.mensualiteTotale), c2(l.prixRevente), c2(l.marge)]).toEqual([mens, tak, tot, rev, marge]);
      }
      for (const d of c.nonEligibles) expect(g.find((x) => x.duree === d)).toEqual({ duree: d, eligible: false });
    }
  });

  it('plafond de durée par segment', () => {
    expect(dureesEligibles('fonctionnaire')).toEqual([...DUREES]);
    expect(dureesEligibles('societe')).toEqual([12, 24, 36, 48, 60]);
    expect(dureeValide('salarie', 84)).toBe(60);
    expect(dureeValide('fonctionnaire', 84)).toBe(84);
    expect(dureeValide('salarie', 13)).toBe(12);
  });

  it('avance supérieure au prix : montant nul, pas de NaN', () => {
    const l = ligne({ ...PARAMETRES_DEFAUT, prix: 100000, avance: 150000 }, 48);
    expect(l.mensualite).toBe(0);
    expect(l.takaful).toBe(0);
    const v = ligne({ ...PARAMETRES_DEFAUT, prix: Number.NaN, avance: Number.NaN }, 48);
    expect(Number.isFinite(v.mensualiteTotale)).toBe(true);
  });

  it('le module n’expose aucun taux', () => {
    const exportes = JSON.stringify(Object.fromEntries(Object.entries(sim).filter(([, v]) => typeof v !== 'function')));
    expect(exportes).not.toMatch(/taux/i);
    expect(exportes).not.toMatch(/0\.0[67]/);
  });
});
