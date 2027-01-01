// Données du cockpit Direction : pilotage() + pilotage_presence() + cockpit(),
// chargés ensemble et partagés par les trois onglets. Dernière copie gardée
// sur l'appareil pour rester consultable hors connexion.

import { useCallback, useEffect, useState } from 'react';
import { calculerCockpit, type Cockpit } from '../domain/cockpit';
import type { Compteurs } from '../domain/compteur';
import type { Pilotage, PresencePilotage } from '../domain/pilotage';
import { chargerPilotage, chargerPresence } from './pilotage';
import { lireContacts, lireMeta, lireShowrooms, lireVisites } from './stockage';
import { supabase, supabaseConfigure } from './supabase';

const CLE_PERIODE = 'daa-pilotage-periode';

export async function chargerCockpit(jours: number | null, moi: { user_id: string; nom: string; agence: string }): Promise<Cockpit | null> {
  if (!supabaseConfigure) {
    const [s, v, c, annuaire] = await Promise.all([lireShowrooms(), lireVisites(), lireContacts(),
      lireMeta<{ user_id: string; nom: string; agence: string }[]>('equipe-demo')]);
    // démonstration : l'équipe se résume aux auteurs des visites présentes sur l'appareil
    // (ou à l'annuaire de démonstration, s'il a été chargé)
    const auteurs = [...new Set(v.map((x) => x.user_id))];
    const equipe = annuaire ?? auteurs.map((id, i) => id === moi.user_id ? moi : { user_id: id, nom: `Commercial ${i + 1}`, agence: 'Démonstration' });
    return calculerCockpit(s, v, c, jours, equipe);
  }
  const cle = `daa-cockpit-${jours ?? 'tout'}`;
  const { data, error } = await supabase.rpc('cockpit', { p_jours: jours });
  if (!error && data) {
    localStorage.setItem(cle, JSON.stringify(data));
    return data as Cockpit;
  }
  const cache = localStorage.getItem(cle);
  if (cache) return JSON.parse(cache) as Cockpit;
  // fonction pas encore installée : le cockpit s'affiche avec les indicateurs du lot 2
  if (error?.code === 'PGRST202' || /cockpit/.test(error?.message ?? '')) return null;
  throw new Error(navigator.onLine ? `Cockpit indisponible : ${error?.message ?? 'réponse vide'}` : 'Cockpit indisponible hors connexion.');
}

/** Compteur anonyme du simulateur ; null tant que la migration n'est pas installée. */
async function chargerCompteurs(): Promise<Compteurs | null> {
  if (!supabaseConfigure) return null;
  const cle = 'daa-simu-compteurs';
  const { data, error } = await supabase.rpc('simu_compteurs');
  if (!error && data) {
    localStorage.setItem(cle, JSON.stringify(data));
    return data as Compteurs;
  }
  return JSON.parse(localStorage.getItem(cle) ?? 'null') as Compteurs | null;
}

export interface DonneesCockpit {
  jours: number | null;
  choisir: (j: number | null) => void;
  pilotage: Pilotage | null;
  presence: PresencePilotage | null;
  cockpit: Cockpit | null;
  compteurs: Compteurs | null;
  depuisCache: boolean;
  chargement: boolean;
  erreur: string;
  recharger: () => void;
}

/** `pret` : référentiel local chargé (mode démonstration) — relance le calcul quand il arrive. */
export function useCockpit(moi: { user_id: string; nom: string; agence: string }, pret = true): DonneesCockpit {
  const [jours, setJours] = useState<number | null>(() => {
    const v = localStorage.getItem(CLE_PERIODE);
    return v === 'tout' ? null : v ? Number(v) : 30;
  });
  const [pilotage, setPilotage] = useState<Pilotage | null>(null);
  const [presence, setPresence] = useState<PresencePilotage | null>(null);
  const [cockpit, setCockpit] = useState<Cockpit | null>(null);
  const [compteurs, setCompteurs] = useState<Compteurs | null>(null);
  const [depuisCache, setDepuisCache] = useState(false);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState('');
  const [tour, setTour] = useState(0);
  const { user_id, nom, agence } = moi;

  const charger = useCallback(async (j: number | null) => {
    setChargement(true);
    setErreur('');
    try {
      const [p, pr, c, n] = await Promise.all([
        chargerPilotage(j),
        chargerPresence(j).catch(() => null),
        chargerCockpit(j, { user_id, nom, agence }).catch(() => null),
        chargerCompteurs().catch(() => null),
      ]);
      setPilotage(p.donnees);
      setDepuisCache(p.depuisCache);
      setPresence(pr);
      setCockpit(c);
      setCompteurs(n);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Pilotage indisponible.');
    } finally {
      setChargement(false);
    }
  }, [user_id, nom, agence]);

  useEffect(() => { if (pret) void charger(jours); }, [charger, jours, tour, pret]);

  return {
    jours,
    choisir: (j) => { localStorage.setItem(CLE_PERIODE, j === null ? 'tout' : String(j)); setJours(j); },
    pilotage, presence, cockpit, compteurs, depuisCache, chargement, erreur,
    recharger: () => setTour((t) => t + 1),
  };
}
