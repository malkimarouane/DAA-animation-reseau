import { describe, expect, it } from 'vitest';
import {
  ajouterContact, cloturer, declarerNonRealisable, estConforme, gestePeutEtreRealise, gesteSuivant,
  nouvelleVisite, peutCloturer, realiser,
} from './protocole';
import type { VisiteEnCours } from './types';

const T0 = new Date('2026-12-07T09:00:00Z');

function visiteRemplie(): VisiteEnCours {
  let v = nouvelleVisite('s1', T0, 'v1');
  v = { ...v, saisie: ajouterContact(v.saisie, 'Yassine Berrada', 'Conseiller commercial') };
  v = { ...v, saisie: { ...v.saisie, g2: { supports: { carte: true, fiche: false, plv: false } } } };
  v = { ...v, saisie: { ...v.saisie, g3: { demos: 2, modele: 'Tucson' } } };
  v = { ...v, saisie: { ...v.saisie, g4: { contenu: 'Plus de simulateurs', attentes: ['Simulateur'] } } };
  v = { ...v, saisie: { ...v.saisie, g5: { dans_jours: 30 } } };
  return v;
}

const toutRealiser = (v: VisiteEnCours) => ([1, 2, 3, 4, 5] as const).reduce(realiser, v);

describe('RM-01 — clôture', () => {
  it('refuse la clôture tant que les cinq gestes ne sont pas traités', () => {
    let v = visiteRemplie();
    v = realiser(realiser(realiser(realiser(v, 1), 2), 3), 4);
    expect(peutCloturer(v)).toBe(false);
    expect(() => cloturer(v)).toThrow(/RM-01/);
  });
  it('accepte la clôture quand chaque geste est réalisé ou déclaré non réalisable', () => {
    let v = visiteRemplie();
    v = realiser(realiser(realiser(realiser(v, 1), 2), 4), 5);
    v = declarerNonRealisable(v, 3, 'aucun conseiller disponible');
    expect(peutCloturer(v)).toBe(true);
  });
  it('refuse un geste non réalisable sans motif', () => {
    const v = declarerNonRealisable(visiteRemplie(), 3, '   ');
    expect(v.traitements[3].statut).toBe('a_faire');
  });
});

describe('RM-02 — conformité', () => {
  it('conforme si et seulement si les cinq gestes sont réalisés', () => {
    expect(estConforme(toutRealiser(visiteRemplie()))).toBe(true);
    const partielle = declarerNonRealisable(realiser(realiser(realiser(realiser(visiteRemplie(), 1), 2), 3), 5), 4, 'échange trop court');
    expect(estConforme(partielle)).toBe(false);
    expect(cloturer(partielle).conforme).toBe(false);
  });
});

describe('RM-03 / RM-04 — preuves minimales', () => {
  it('geste 1 : un contact suffit, aucun contact bloque', () => {
    const v = nouvelleVisite('s1', T0, 'v');
    expect(gestePeutEtreRealise(1, v.saisie)).toBe(false);
    expect(gestePeutEtreRealise(1, ajouterContact(v.saisie, 'A B', 'Chef des ventes'))).toBe(true);
    expect(realiser(v, 1).traitements[1].statut).toBe('a_faire');
  });
  it('geste 3 : exige au moins une démo ET le modèle', () => {
    const s = nouvelleVisite('s1', T0, 'v').saisie;
    expect(gestePeutEtreRealise(3, { ...s, g3: { demos: 1, modele: '' } })).toBe(false);
    expect(gestePeutEtreRealise(3, { ...s, g3: { demos: 0, modele: 'Clio' } })).toBe(false);
    expect(gestePeutEtreRealise(3, { ...s, g3: { demos: 1, modele: 'Clio' } })).toBe(true);
  });
  it('geste 2 : au moins un support', () => {
    const s = nouvelleVisite('s1', T0, 'v').saisie;
    expect(gestePeutEtreRealise(2, s)).toBe(false);
    expect(gestePeutEtreRealise(2, { ...s, g2: { supports: { carte: false, fiche: false, plv: true } } })).toBe(true);
  });
});

describe('RM-09 — contacts', () => {
  it('fusionne un doublon de nom (casse et espaces)', () => {
    let s = nouvelleVisite('s1', T0, 'v').saisie;
    s = ajouterContact(s, 'Yassine Berrada', 'Conseiller commercial');
    s = ajouterContact(s, '  yassine   BERRADA ', 'Chef des ventes');
    expect(s.g1.contacts).toHaveLength(1);
  });
});

describe('enchaînement des gestes', () => {
  it('ouvre le suivant non traité, en revenant au début si besoin', () => {
    let v = realiser(visiteRemplie(), 2);
    expect(gesteSuivant(v, 2)).toBe(3);
    v = realiser(realiser(realiser(v, 3), 4), 5);
    expect(gesteSuivant(v, 5)).toBe(1);
  });
});

describe('cloturer — charge utile envoyée au serveur', () => {
  it('produit les payloads du brief §5', () => {
    const c = cloturer(toutRealiser(visiteRemplie()), new Date('2026-12-07T09:02:00Z'));
    expect(c.gestes.map((g) => g.geste)).toEqual([1, 2, 3, 4, 5]);
    expect(c.gestes[0].payload).toEqual({ contacts: [{ nom: 'Yassine Berrada', fonction: 'Conseiller commercial' }] });
    expect(c.gestes[1].payload).toEqual({ supports: { carte: true, fiche: false, plv: false } });
    expect(c.gestes[2].payload).toEqual({ demos: 2, modele: 'Tucson' });
    expect(c.gestes[4].payload).toEqual({ dans_jours: 30, date_cible: '2027-01-06' });
    expect(c.fin_at).toBe('2026-12-07T09:02:00.000Z');
    expect(c.presence_geo).toBe(false);
  });
  it('un geste non réalisable porte son motif et une charge vide', () => {
    let v = realiser(realiser(realiser(realiser(visiteRemplie(), 1), 2), 3), 4);
    v = declarerNonRealisable(v, 5, 'pas de date');
    const g5 = cloturer(v).gestes[4];
    expect(g5).toEqual({ geste: 5, realise: false, motif_echec: 'pas de date', payload: {} });
  });
});
