import { describe, expect, it } from 'vitest';
import { distanceM, estCouvert, evaluerPresence, joursDepuis, memeJour } from './reseau';

describe('RM-05 — présence', () => {
  it('confirme sous 3 000 m et ne rend que booléen + distance', () => {
    const site = { lat: 34.015, lng: -6.836 }; // Avenue Hassan II
    const pres = evaluerPresence({ lat: 34.02, lng: -6.84 }, site);
    expect(pres.presence_geo).toBe(true);
    expect(Object.keys(pres).sort()).toEqual(['distance_m', 'presence_geo']);
    expect(evaluerPresence({ lat: 33.61, lng: -7.53 }, site).presence_geo).toBe(false); // Casablanca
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
