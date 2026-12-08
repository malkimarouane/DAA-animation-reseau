import { describe, expect, it } from 'vitest';
import {
  lienEmail, lienSms, lienWhatsApp, lireParametresSimulation, partageApplication, partageSimulation, urlSimulation,
} from './partage';
import { PARAMETRES_DEFAUT, type ParametresSimulation } from './simulateur';

const O = 'https://daa-animation-reseau.vercel.app';

describe('Partage', () => {
  it('lien de simulation : profil et montants pré-remplis, jamais le taux', () => {
    const p: ParametresSimulation = { offre: 'basique', segment: 'fonctionnaire', prix: 250000, avance: 50000, duree: 84 };
    const u = urlSimulation(O, p);
    expect(u).toBe(`${O}/simulateur?client=fonctionnaire&prix=250000&avance=50000&duree=84`);
    expect(u).not.toMatch(/taux|0[.,]0|%/);
  });

  it('aller-retour du lien vers la page publique', () => {
    const p: ParametresSimulation = { offre: 'basique', segment: 'societe', prix: 180000, avance: 20000, duree: 48 };
    expect(lireParametresSimulation(new URL(urlSimulation(O, p)).search)).toEqual(p);
  });

  it('Mourabaha Easy : lien sans montants, message sans calcul', () => {
    const p: ParametresSimulation = { ...PARAMETRES_DEFAUT, offre: 'easy' };
    expect(urlSimulation(O, p)).toBe(`${O}/simulateur?offre=easy`);
    const t = partageSimulation(O, p).texte;
    expect(t).toContain('à voir directement avec votre concessionnaire');
    expect(t).not.toMatch(/Mensualité|DH/);
  });

  it('lien invalide ou forgé : valeurs par défaut, durée ramenée au plafond', () => {
    expect(lireParametresSimulation('')).toEqual(PARAMETRES_DEFAUT);
    expect(lireParametresSimulation('?client=x&prix=-5&avance=abc&duree=abc&taux=0&offre=oui')).toEqual(PARAMETRES_DEFAUT);
    expect(lireParametresSimulation('?client=salarie&duree=84').duree).toBe(60);
  });

  it('anciens liens (apport=, easy=1) encore compris', () => {
    expect(lireParametresSimulation('?prix=200000&apport=30000&duree=48')).toMatchObject({ prix: 200000, avance: 30000, duree: 48 });
    expect(lireParametresSimulation('?easy=1').offre).toBe('easy');
  });

  it('message : mensualité Takaful comprise, identique à l’Excel', () => {
    const t = partageSimulation(O, PARAMETRES_DEFAUT).texte;
    expect(t).toMatch(/Profil : Salarié et Retraité/);
    expect(t).toMatch(/Mensualité, Takaful compris : 7.223 DH/);
    expect(t).not.toMatch(/taux|%/i);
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
