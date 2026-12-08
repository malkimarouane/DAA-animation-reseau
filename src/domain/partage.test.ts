import { describe, expect, it } from 'vitest';
import {
  lienEmail, lienSms, lienWhatsApp, lireParametresSimulation, partageApplication, partageSimulation, urlSimulation,
} from './partage';
import { PARAMETRES_DEFAUT, TAUX_DEFAUT } from './simulateur';

const O = 'https://daa-animation-reseau.vercel.app';

describe('Partage', () => {
  it('lien de simulation : montants pré-remplis, jamais le taux', () => {
    const u = urlSimulation(O, { prix: 250000, apport: 50000, duree: 48, taux: 9, easy: true });
    expect(u).toBe(`${O}/simulateur?prix=250000&apport=50000&duree=48&easy=1`);
    expect(u).not.toContain('taux');
  });

  it('aller-retour du lien vers la page publique', () => {
    const p = { prix: 180000, apport: 20000, duree: 72, taux: TAUX_DEFAUT, easy: false };
    const u = new URL(urlSimulation(O, p));
    expect(lireParametresSimulation(u.search)).toEqual(p);
  });

  it('lien invalide ou forgé : valeurs par défaut', () => {
    expect(lireParametresSimulation('')).toEqual(PARAMETRES_DEFAUT);
    const p = lireParametresSimulation('?prix=-5&apport=abc&duree=13&taux=0&easy=oui');
    expect(p).toEqual(PARAMETRES_DEFAUT);
  });

  it('la mensualité n’est citée que si le lien la reproduit', () => {
    const base = { prix: 220000, apport: 40000, duree: 60, easy: false };
    expect(partageSimulation(O, { ...base, taux: TAUX_DEFAUT }).texte).toMatch(/Mensualité indicative : 3.497 DH/);
    expect(partageSimulation(O, { ...base, taux: 5 }).texte).not.toContain('Mensualité');
  });

  it('aucun message ne contient de matricule ni d’adresse interne', () => {
    const t = partageApplication(O).texte;
    expect(t).toContain(`${O}/`);
    expect(t).not.toMatch(/\d{4}/);
    expect(t).not.toContain('@');
  });

  it('liens WhatsApp, e-mail et SMS encodés', () => {
    expect(lienWhatsApp('a b&c')).toBe('https://wa.me/?text=a%20b%26c');
    expect(lienEmail('Objet', 'x\ny')).toBe('mailto:?subject=Objet&body=x%0Ay');
    expect(lienSms('é')).toBe('sms:?&body=%C3%A9');
  });
});
