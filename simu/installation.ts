// État d'installation : ouverture depuis l'écran d'accueil, invite d'Android,
// type de téléphone et navigateurs intégrés (WhatsApp, Facebook…) qui ne savent pas installer.
import { useSyncExternalStore } from 'react';

interface InviteInstallation extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type Appareil = 'iphone' | 'android' | 'autre';

const ua = navigator.userAgent;
export const appareil: Appareil =
  /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iphone' : /Android/.test(ua) ? 'android' : 'autre';

export const navigateurIntegre =
  /FBAN|FBAV|Instagram|WhatsApp|LinkedInApp|; wv\)/.test(ua) || (appareil === 'iphone' && !/Safari\//.test(ua));

export const ouverteDepuisAccueil =
  window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

interface Etat { invite: InviteInstallation | null; installee: boolean }
let etat: Etat = { invite: null, installee: false };
const abonnes = new Set<() => void>();
const changer = (e: Partial<Etat>) => { etat = { ...etat, ...e }; abonnes.forEach((f) => f()); };

// écouté dès le chargement : Chrome n'émet l'événement qu'une fois
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); changer({ invite: e as InviteInstallation }); });
window.addEventListener('appinstalled', () => changer({ invite: null, installee: true }));

export const useInstallation = () =>
  useSyncExternalStore((f) => { abonnes.add(f); return () => { abonnes.delete(f); }; }, () => etat);

/** Affiche l'invite d'Android. Faux si le téléphone n'en propose pas : montrer alors le guide. */
export async function installer(): Promise<boolean> {
  const { invite } = etat;
  if (!invite) return false;
  changer({ invite: null }); // une invite ne sert qu'une fois
  try { await invite.prompt(); return true; } catch { return false; }
}
