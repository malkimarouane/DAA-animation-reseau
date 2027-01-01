import { describe, expect, it } from 'vitest';
import { ORIGINE_SIMU } from './simulateur-vendeur';
import { encoderQR } from '../outils/qr';
import {
  afficherTelephone, classementDemo, explication, lireJeton, normaliserTelephone, suivreClient, urlVendeur, type SuiviClient,
} from './vendeurs';

const J = '3f2b8c1e-5a6d-4e7f-8a9b-0c1d2e3f4a5b';
const t0 = new Date('2027-01-05T10:00:00Z');
const apres = (min: number) => new Date(t0.getTime() + min * 60000);
const f = 'fonctionnaire' as const;

describe('Vendeurs ambassadeurs', () => {
  it('téléphone marocain : formats courants, refus du reste', () => {
    for (const x of ['0612345678', '06 12 34 56 78', '+212 612-345678', '00212612345678', '+212 (0)612345678']) expect(normaliserTelephone(x)).toBe('+212612345678');
    for (const x of ['', '0612', '0812345678', '+33612345678', '06123456789']) expect(normaliserTelephone(x)).toBeNull();
    expect(afficherTelephone('+212612345678')).toBe('06 12 34 56 78');
  });

  it('QR personnel : un jeton seul, lisible, jamais de nom', () => {
    const u = urlVendeur(ORIGINE_SIMU, J);
    expect(lireJeton(new URL(u).search)).toBe(J);
    expect(lireJeton('?v=abc')).toBeNull();
    expect(lireJeton('?prix=1')).toBeNull();
    expect(() => encoderQR(u)).not.toThrow();
  });

  it('un client = une simulation', () => {
    const jouer = (prec: SuiviClient | null, prix: number, min: number, jour = 'j1') => suivreClient(prec, { prix, segment: f }, apres(min), jour, `id${min}`);
    const a = jouer(null, 250000, 0);
    expect(a.nouvelle).toBe(true);
    expect(jouer(a.suivi, 250000, 1).nouvelle).toBe(false);          // durée ou avance changée
    const b = jouer(a.suivi, 240000, 2);
    expect(b.nouvelle).toBe(false);                                   // prix négocié dans la foulée
    expect(b.suivi.id).toBe('id0');
    expect(jouer(b.suivi, 180000, 11).nouvelle).toBe(false);         // 9 min après la dernière activité
    expect(jouer(b.suivi, 180000, 12).nouvelle).toBe(true);          // 10 min : autre client
    expect(jouer(b.suivi, 240000, 60).nouvelle).toBe(false);         // même client qui revient
    expect(jouer(b.suivi, 240000, 60, 'j2').nouvelle).toBe(true);    // un autre jour
    expect(jouer({ ...b.suivi, pdf: true }, 180000, 3).nouvelle).toBe(true); // PDF parti, client suivant
    expect(jouer({ ...b.suivi, pdf: true }, 240000, 3).nouvelle).toBe(false);
  });

  it('dit ce qui manque pour être ambassadeur', () => {
    const c = classementDemo([{ id: 's', marque: 'Kia', zone: 'Maârif', ville: 'Casablanca' }], t0);
    const e = (nom: string) => explication(c.vendeurs.find((v) => v.nom.startsWith(nom))!, c.reglages);
    expect(e('Yassine')).toBe('');
    expect(e('Omar')).toBe('Seuil atteint, à confirmer à partir du 13/01');
    expect(e('Salma')).toBe('Encore 2 simulations pour devenir ambassadeur');
    expect(e('Karim')).toBe('Aucune simulation en 30 jours');
    expect(e('Rime')).toContain('pas encore ouvert');
    expect(explication({ ...c.vendeurs[2], jours: 2, confirmation: null }, c.reglages)).toContain('2 jours seulement');
  });
});
