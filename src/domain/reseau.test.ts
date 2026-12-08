import { describe, expect, it } from 'vitest';
import { distanceM, estCouvert, evaluerPresence, joursDepuis, memeJour, presenceImpossible } from './reseau';

describe('RM-05 révisée — présence à 100 m', () => {
  const site = { lat: 34.015, lng: -6.836 };
  const at = '2026-12-08T09:00:00Z';
  it('présent à moins de 100 m, sans renvoyer la position du téléphone', () => {
    const p = evaluerPresence({ lat: 34.0154, lng: -6.8363, precision_m: 15, at }, site);
    expect(p.statut).toBe('present');
    expect(p.presence_geo).toBe(true);
    expect(p.distance_m).toBeLessThanOrEqual(100);
    expect(p.position_proposee).toBeUndefined();
    expect(JSON.stringify(p)).not.toContain('34.0154');
  });
  it('hors périmètre au-delà de 100 m', () => {
    const p = evaluerPresence({ lat: 34.017, lng: -6.836, precision_m: 10, at }, site); // ≈ 220 m
    expect(p.statut).toBe('hors_perimetre');
    expect(p.presence_geo).toBe(false);
  });
  it('non vérifiable si la précision dépasse 100 m', () => {
    const p = evaluerPresence({ lat: 34.015, lng: -6.836, precision_m: 450, at }, site);
    expect(p.statut).toBe('non_verifiable');
    expect(p.motif).toBe('precision_insuffisante');
  });
  it('point de vente sans coordonnées : position proposée si la mesure est précise', () => {
    const p = evaluerPresence({ lat: 33.59512345, lng: -7.6187, precision_m: 20, at }, { lat: null, lng: null });
    expect(p.statut).toBe('non_verifiable');
    expect(p.motif).toBe('coordonnees_absentes');
    expect(p.position_proposee).toEqual({ lat: 33.595123, lng: -7.6187, precision_m: 20, at });
    expect(evaluerPresence({ lat: 33.6, lng: -7.6, precision_m: 80, at }, { lat: null, lng: null }).position_proposee).toBeNull();
  });
  it('position refusée : non vérifiable', () => {
    expect(presenceImpossible('refus', at)).toMatchObject({ statut: 'non_verifiable', motif: 'refus', presence_geo: false });
  });
  it('distance Rabat–Casablanca ≈ 80 km', () => {
    const d = distanceM(34.015, -6.836, 33.61, -7.53);
    expect(d).toBeGreaterThan(75000);
    expect(d).toBeLessThan(85000);
  });
});

describe('RM-06 — couverture à 30 jours', () => {
  const now = new Date('2026-12-07T10:00:00Z');
  it('30 jours pile = couvert, 31 = non couvert, jamais = non couvert', () => {
    expect(estCouvert('2026-11-07T10:00:00Z', now)).toBe(true);
    expect(estCouvert('2026-11-06T10:00:00Z', now)).toBe(false);
    expect(estCouvert(null, now)).toBe(false);
  });
  it('compte les jours calendaires sur le fuseau Africa/Casablanca', () => {
    // le décalage de Casablanca varie (UTC+0 / UTC+1, Ramadan) : on s'appuie sur la base tz
    expect(joursDepuis('2026-12-06T22:30:00Z', now)).toBe(1);
    expect(joursDepuis('2026-12-07T08:00:00Z', now)).toBe(0);
    expect(memeJour('2026-12-07T00:30:00Z', now)).toBe(true);
    expect(memeJour('2026-12-06T21:00:00Z', now)).toBe(false);
  });
});
