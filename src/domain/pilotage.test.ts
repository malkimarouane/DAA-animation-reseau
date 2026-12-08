import { describe, expect, it } from 'vitest';
import { calculerPilotage, calculerPresence, champCsv, lignesExportLocales, moisExport, pourcentage, versCsv } from './pilotage';
import type { GestePayload, Showroom, VisiteLocale } from './types';

const NOW = new Date('2026-12-07T10:00:00Z');
const jours = (n: number) => new Date(NOW.getTime() - n * 86400000).toISOString();

const sr = (id: string, ville: Showroom['ville'], groupe: string | null, actif = true): Showroom => ({
  id, code: id, marque: `M${id}`, zone: 'Zone', ville, groupe, lat: null, lng: null, anime: false, financeur: 'Aucun', actif,
});

const SHOWROOMS: Showroom[] = [
  sr('a', 'Casablanca', 'Bugshan'),
  sr('b', 'Casablanca', 'Bugshan'),
  sr('c', 'Casablanca', null),
  sr('d', 'Rabat', 'M Automotive'),
  sr('e', 'Rabat', 'M Automotive', false), // inactif : hors dénominateur
];

function visite(id: string, showroom_id: string, debut: string, o: { conforme?: boolean; demos?: number; attentes?: string[]; cible?: string } = {}): VisiteLocale {
  const g = (geste: 1 | 2 | 3 | 4 | 5, realise: boolean, payload: Record<string, unknown> = {}): GestePayload =>
    ({ geste, realise, motif_echec: realise ? null : 'x', payload });
  const conforme = o.conforme ?? true;
  return {
    id, showroom_id, debut_at: debut, fin_at: debut, motif: 'signature', conforme, presence_geo: false, distance_m: null,
    user_id: 'u', sync_status: 'synced', tentatives: 0,
    gestes: [
      g(1, conforme, { contacts: [{ nom: 'A', fonction: 'B' }, { nom: 'C', fonction: 'D' }] }),
      g(2, conforme),
      g(3, o.demos !== undefined, { demos: o.demos, modele: 'Clio' }),
      g(4, o.attentes !== undefined, { contenu: 'Texte; avec "guillemets"', attentes: o.attentes ?? [] }),
      g(5, o.cible !== undefined, { dans_jours: 14, date_cible: o.cible }),
    ],
  };
}

const VISITES = [
  visite('v1', 'a', jours(2), { demos: 2, attentes: ['Simulateur', 'Délais'] }),
  visite('v2', 'a', jours(45), { demos: 1 }),                        // hors 30 j
  visite('v3', 'b', jours(30), { conforme: false, demos: 3, attentes: ['Délais'] }), // borne incluse : couvert
  visite('v4', 'd', jours(31), { cible: '2026-11-20' }),            // non couvert, rdv échu (17 j)
];

describe('§7 — taux de couverture (RM-06)', () => {
  const p = calculerPilotage(SHOWROOMS, VISITES, 30, NOW);
  it('dénominateur = showrooms ACTIFS du périmètre, jamais les showrooms visités', () => {
    expect(p.reseau).toEqual({ sites: 4, couverts: 2 });
    expect(pourcentage(p.reseau.couverts, p.reseau.sites)).toBe(50);
  });
  it('ventilation par ville et par groupe (sans groupe → Indépendant)', () => {
    expect(p.par_ville).toEqual([
      { cle: 'Casablanca', sites: 3, couverts: 2 },
      { cle: 'Rabat', sites: 1, couverts: 0 },
    ]);
    expect(p.par_groupe).toEqual([
      { cle: 'Bugshan', sites: 2, couverts: 2 },
      { cle: 'Indépendant', sites: 1, couverts: 0 },
      { cle: 'M Automotive', sites: 1, couverts: 0 },
    ]);
  });
  it('pourcentage nul sur périmètre vide', () => expect(pourcentage(0, 0)).toBe(0));
});

describe('§7 — indicateurs de période', () => {
  it('30 jours glissants, bornes incluses', () => {
    const p = calculerPilotage(SHOWROOMS, VISITES, 30, NOW);
    expect(p.visites_totales).toBe(2);           // v1, v3
    expect(p.visites_conformes).toBe(1);         // v1 (RM-02 : v3 partielle)
    expect(p.demonstrations).toBe(5);            // 2 + 3
    expect(p.verbatims).toBe(2);
    expect(p.attentes).toEqual([{ attente: 'Délais', citations: 2 }, { attente: 'Simulateur', citations: 1 }]);
  });
  it('depuis le lancement', () => {
    const p = calculerPilotage(SHOWROOMS, VISITES, null, NOW);
    expect(p.visites_totales).toBe(4);
    expect(p.demonstrations).toBe(6);
    // la couverture reste à 30 jours, quelle que soit la période
    expect(p.reseau.couverts).toBe(2);
  });
});

describe('RM-07 / RM-08 — alertes', () => {
  const p = calculerPilotage(SHOWROOMS, VISITES, 30, NOW);
  it('sans passage depuis plus de 30 jours ou jamais visité, sites actifs seulement', () => {
    expect(p.alertes.filter((a) => a.type === 'sans_passage_30j').map((a) => a.showroom_id).sort()).toEqual(['c', 'd']);
  });
  it('date annoncée au geste 5 dépassée de plus de 7 jours', () => {
    expect(p.alertes.filter((a) => a.type === 'rdv_echu').map((a) => a.showroom_id)).toEqual(['d']);
    const proche = calculerPilotage(SHOWROOMS, [visite('x', 'd', jours(31), { cible: '2026-11-30' })], 30, NOW);
    expect(proche.alertes.some((a) => a.type === 'rdv_echu')).toBe(false); // 7 jours : pas encore
  });
});

describe('§9 — export CSV', () => {
  it('BOM UTF-8, séparateur « ; », une ligne par visite', () => {
    const csv = versCsv(lignesExportLocales(SHOWROOMS, VISITES, '2026-11-01', '2026-11-30'));
    expect(csv.startsWith('﻿Date;Heure;Ville;Groupe;Point de vente;Conforme;Duree_s;Contacts;Demos;Attentes;Verbatim\r\n')).toBe(true);
    const lignes = csv.trim().split('\r\n');
    expect(lignes).toHaveLength(3); // en-tête + v4 (6 nov.) + v3 (7 nov.)
    expect(lignes[1]).toBe('06/11/2026;10:00;Rabat;M Automotive;Md — Zone;Oui;0;2;0;;');
    expect(lignes[2]).toBe('07/11/2026;10:00;Casablanca;Bugshan;Mb — Zone;Non;0;0;3;Délais;"Texte; avec ""guillemets"""');
  });
  it('échappe le point-virgule et les guillemets', () => {
    expect(champCsv('Texte; avec "guillemets"')).toBe('"Texte; avec ""guillemets"""');
    expect(champCsv('simple')).toBe('simple');
  });
  it('mois proposés : du plus récent au plus ancien', () => {
    const m = moisExport(NOW, 3);
    expect(m.map((x) => x.cle)).toEqual(['2026-12', '2026-11', '2026-10']);
    expect(m[1]).toMatchObject({ debut: '2026-11-01', fin: '2026-11-30', libelle: 'novembre 2026' });
  });
});

describe('contrôle de présence — pilotage', () => {
  it('compte les résultats de la période et les sites géolocalisés', () => {
    const geo = SHOWROOMS.map((s) => (s.id === 'a' ? { ...s, lat: 33.6, lng: -7.5 } : s));
    const v = [
      { ...visite('p1', 'a', jours(1)), presence_statut: 'present' as const },
      { ...visite('p2', 'b', jours(2)), presence_statut: 'hors_perimetre' as const },
      { ...visite('p3', 'c', jours(3)), presence_statut: 'non_verifiable' as const,
        position_proposee: { lat: 33.59, lng: -7.61, precision_m: 12, at: jours(3) } },
      visite('p4', 'd', jours(4)),
      { ...visite('p5', 'a', jours(60)), presence_statut: 'present' as const }, // hors période
    ];
    const r = calculerPresence(geo, v, 30, NOW);
    expect(r).toMatchObject({ visites: 4, present: 1, hors_perimetre: 1, non_verifiable: 1, non_effectue: 1 });
    expect(r.sites).toBe(4); // e inactif
    expect(r.sites_geolocalises).toBe(1);
    expect(r.a_valider.map((x) => x.showroom_id)).toEqual(['c']);
  });
});
