// État applicatif : référentiel en cache, visites locales, synchronisation.

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Contact, Showroom, VisiteCloturee, VisiteLocale } from '../domain/types';
import { CONTACTS_DEMO, SHOWROOMS_DEMO } from './demo';
import {
  enregistrerVisiteLocale, fusionnerContacts, lireContacts, lireShowrooms, lireVisites, remplacerReferentiel,
} from './stockage';
import { supabaseConfigure } from './supabase';
import { derniersPassagesServeur, synchroniser, type DerniersPassages, type RapportSync } from './sync';

export interface Reseau {
  pret: boolean;
  showrooms: Showroom[];
  contacts: Contact[];
  visites: VisiteLocale[];
  /** Dernier passage connu par showroom : serveur (tous utilisateurs) + visites locales. */
  dernierPassage: (showroom_id: string) => string | null;
  enAttente: number;
  enErreur: number;
  enLigne: boolean;
  synchronisation: boolean;
  dernierRapport: RapportSync | null;
  consigner: (v: VisiteCloturee) => Promise<void>;
  synchroniserMaintenant: () => Promise<void>;
}

export function useReseau(user_id: string): Reseau {
  const [pret, setPret] = useState(false);
  const [showrooms, setShowrooms] = useState<Showroom[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [visites, setVisites] = useState<VisiteLocale[]>([]);
  const [passages, setPassages] = useState<DerniersPassages>({});
  const [enLigne, setEnLigne] = useState(navigator.onLine);
  const [synchronisation, setSynchronisation] = useState(false);
  const [dernierRapport, setDernierRapport] = useState<RapportSync | null>(null);

  const recharger = useCallback(async () => {
    let s = await lireShowrooms();
    if (!s.length && !supabaseConfigure) {
      await remplacerReferentiel(SHOWROOMS_DEMO, CONTACTS_DEMO);
      s = await lireShowrooms();
    }
    const [c, v, p] = await Promise.all([lireContacts(), lireVisites(), derniersPassagesServeur()]);
    setShowrooms(s);
    setContacts(c);
    setVisites(v.filter((x) => x.user_id === user_id));
    setPassages(p);
    setPret(true);
  }, [user_id]);

  const synchroniserMaintenant = useCallback(async () => {
    setSynchronisation(true);
    try {
      setDernierRapport(await synchroniser());
    } finally {
      setSynchronisation(false);
      await recharger();
    }
  }, [recharger]);

  // §4.3 : synchro à l'ouverture et au retour du réseau
  useEffect(() => {
    void recharger().then(synchroniserMaintenant);
    const enligne = () => { setEnLigne(true); void synchroniserMaintenant(); };
    const horsligne = () => setEnLigne(false);
    const visible = () => { if (document.visibilityState === 'visible' && navigator.onLine) void synchroniserMaintenant(); };
    window.addEventListener('online', enligne);
    window.addEventListener('offline', horsligne);
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.removeEventListener('online', enligne);
      window.removeEventListener('offline', horsligne);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [recharger, synchroniserMaintenant]);

  const consigner = useCallback(async (v: VisiteCloturee) => {
    // §4.2 : écrite d'abord sur le téléphone, statut pending
    await enregistrerVisiteLocale({ ...v, user_id, sync_status: supabaseConfigure ? 'pending' : 'synced', tentatives: 0 });
    // RM-09 : le CRM local reflète immédiatement les contacts du geste 1
    const g1 = v.gestes.find((g) => g.geste === 1);
    if (g1?.realise) {
      const l = (g1.payload.contacts as { nom: string; fonction: string }[]) ?? [];
      await fusionnerContacts(l.map((c) => ({ id: null, showroom_id: v.showroom_id, nom: c.nom, fonction: c.fonction })));
    }
    await recharger();
    void synchroniserMaintenant();
  }, [user_id, recharger, synchroniserMaintenant]);

  const dernierPassage = useMemo(() => {
    const m: Record<string, string> = { ...passages };
    for (const v of visites) if (!m[v.showroom_id] || v.debut_at > m[v.showroom_id]) m[v.showroom_id] = v.debut_at;
    return (id: string) => m[id] ?? null;
  }, [passages, visites]);

  return {
    pret, showrooms, contacts, visites, dernierPassage, enLigne, synchronisation, dernierRapport,
    enAttente: visites.filter((v) => v.sync_status === 'pending').length,
    enErreur: visites.filter((v) => v.sync_status === 'erreur').length,
    consigner, synchroniserMaintenant,
  };
}
