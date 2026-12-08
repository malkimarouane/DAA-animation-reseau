// Accès aux données du pilotage : RPC Supabase en production, calcul local en
// mode démonstration. Le dernier tableau reçu est gardé sur l'appareil pour
// rester consultable hors connexion.

import { calculerPilotage, calculerPresence, lignesExportLocales, versCsv, type LigneExport, type Pilotage, type PresencePilotage } from '../domain/pilotage';
import { lireShowrooms, lireVisites } from './stockage';
import { supabase, supabaseConfigure } from './supabase';

const cleCache = (jours: number | null) => `daa-pilotage-${jours ?? 'tout'}`;

export interface ResultatPilotage {
  donnees: Pilotage;
  /** true si le serveur n'a pas répondu et que l'on affiche la dernière copie */
  depuisCache: boolean;
}

export async function chargerPilotage(jours: number | null): Promise<ResultatPilotage> {
  if (!supabaseConfigure) {
    const [s, v] = await Promise.all([lireShowrooms(), lireVisites()]);
    return { donnees: calculerPilotage(s, v, jours), depuisCache: false };
  }
  const { data, error } = await supabase.rpc('pilotage', { p_jours: jours });
  if (!error && data) {
    localStorage.setItem(cleCache(jours), JSON.stringify(data));
    return { donnees: data as Pilotage, depuisCache: false };
  }
  const cache = localStorage.getItem(cleCache(jours));
  if (cache && (!navigator.onLine || /fetch|network|Failed to|Load failed/i.test(error?.message ?? ''))) {
    return { donnees: JSON.parse(cache) as Pilotage, depuisCache: true };
  }
  if (error?.code === '42501') throw new Error('Le pilotage est réservé aux rôles manager et direction.');
  throw new Error(navigator.onLine ? `Pilotage indisponible : ${error?.message ?? 'réponse vide'}` : 'Pilotage indisponible hors connexion.');
}

/** Export CSV des visites d'une période (bornes incluses, dates de Casablanca). */
export async function exporterVisites(debut: string, fin: string): Promise<{ csv: string; lignes: number }> {
  let lignes: LigneExport[];
  if (!supabaseConfigure) {
    const [s, v] = await Promise.all([lireShowrooms(), lireVisites()]);
    lignes = lignesExportLocales(s, v, debut, fin);
  } else {
    const { data, error } = await supabase.rpc('export_visites', { p_debut: debut, p_fin: fin });
    if (error) throw new Error(error.code === '42501' ? "L'export est réservé aux rôles manager et direction." : `Export impossible : ${error.message}`);
    lignes = (data ?? []) as LigneExport[];
  }
  return { csv: versCsv(lignes), lignes: lignes.length };
}

export function telecharger(nom: string, contenu: string, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([contenu], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nom;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ─────────────────────────────────────────────────────────────
// Lot 3 — rapports mensuels automatiques (brief §9), générés par pg_cron
// le 1er du mois à 06:00 et archivés côté serveur.
// ─────────────────────────────────────────────────────────────
export interface RapportMensuel { mois: string; genere_at: string; lignes: number; envoye_at: string | null }

export async function listerRapports(): Promise<RapportMensuel[] | null> {
  if (!supabaseConfigure) return null; // mode démonstration : pas de serveur, pas d'automate
  const { data, error } = await supabase.rpc('rapports_mensuels');
  if (error) throw new Error(error.code === '42501' ? 'Le reporting est réservé aux rôles manager et direction.'
    : navigator.onLine ? `Rapports indisponibles : ${error.message}` : 'Rapports indisponibles hors connexion.');
  return (data ?? []) as RapportMensuel[];
}

export async function telechargerRapport(mois: string): Promise<void> {
  const { data, error } = await supabase.rpc('rapport_mensuel_csv', { p_mois: mois });
  if (error || typeof data !== 'string') throw new Error(`Téléchargement impossible : ${error?.message ?? 'rapport introuvable'}`);
  telecharger(`DAA_rapport_mensuel_${mois.slice(0, 7)}.csv`, data);
}

// ─────────────────────────────────────────────────────────────
// Contrôle de présence GPS
// ─────────────────────────────────────────────────────────────
export async function chargerPresence(jours: number | null): Promise<PresencePilotage | null> {
  if (!supabaseConfigure) {
    const [s, v] = await Promise.all([lireShowrooms(), lireVisites()]);
    return calculerPresence(s, v, jours);
  }
  const cle = `daa-presence-${jours ?? 'tout'}`;
  const { data, error } = await supabase.rpc('pilotage_presence', { p_jours: jours });
  if (!error && data) {
    localStorage.setItem(cle, JSON.stringify(data));
    return data as PresencePilotage;
  }
  const cache = localStorage.getItem(cle);
  if (cache) return JSON.parse(cache) as PresencePilotage;
  // fonction absente (SQL pas encore collé) : le bloc n'est simplement pas affiché
  if (error?.code === 'PGRST202' || /pilotage_presence/.test(error?.message ?? '')) return null;
  throw new Error(navigator.onLine ? `Contrôle de présence indisponible : ${error?.message ?? 'réponse vide'}` : 'Contrôle de présence indisponible hors connexion.');
}

/** Valide (ou rejette) une position relevée sur place : elle devient la position du site, toutes marques. */
export async function validerPosition(id: string, accepter: boolean): Promise<void> {
  if (!supabaseConfigure) throw new Error('Validation indisponible en mode démonstration.');
  const { error } = await supabase.rpc('valider_position', { p_id: id, p_accepter: accepter });
  if (error) throw new Error(error.code === '42501' ? 'Validation réservée aux rôles manager et direction.' : error.message);
}
