import { describe, expect, it } from 'vitest';
import { calculerCockpit, parAgence, pointsAttention, variation } from './cockpit';
import { calculerPilotage } from './pilotage';
import type { Contact, GestePayload, Showroom, VisiteLocale } from './types';

const NOW = new Date('2026-12-08T10:00:00Z'); // mardi
const jours = (n: number) => new Date(NOW.getTime() - n * 86400000).toISOString();
const sr = (id: string, ville: Showroom['ville'], financeur: Showroom['financeur'] = 'Aucun'): Showroom => ({
  id, code: id, marque: `M${id}`, zone: 'Zone', ville, groupe: 'G', lat: null, lng: null, anime: false, financeur, actif: true,
});
const SHOWROOMS = [sr('a', 'Casablanca', 'DAA'), sr('b', 'Casablanca'), sr('c', 'Rabat'), sr('d', 'Rabat'), sr('e', 'Tanger')];

function visite(id: string, showroom_id: string, debut: string, user_id: string, o: { conforme?: boolean; demos?: number; duree?: number } = {}): VisiteLocale {
  const ok = o.conforme ?? true;
  const g = (geste: 1 | 2 | 3 | 4 | 5, realise: boolean, payload: Record<string, unknown> = {}): GestePayload =>
    ({ geste, realise, motif_echec: realise ? null : 'plateau inaccessible', payload });
  return {
    id, showroom_id, debut_at: debut, fin_at: new Date(Date.parse(debut) + (o.duree ?? 90) * 1000).toISOString(), motif: 'signature',
    conforme: ok, presence_geo: false, distance_m: null, presence_statut: ok ? 'present' : null, user_id, sync_status: 'synced', tentatives: 0,
    gestes: [g(1, ok), g(2, true), g(3, true, { demos: o.demos ?? 1 }), g(4, true, { contenu: 'Plus vite', attentes: ['Délais'] }), g(5, true)],
  };
}
const VISITES = [
  visite('v1', 'a', jours(1), 'u1', { demos: 2, duree: 80 }),
  visite('v2', 'b', jours(3), 'u1', { conforme: false, duree: 100 }),
  visite('v3', 'c', jours(10), 'u2', { duree: 200 }),
  visite('v4', 'c', jours(40), 'u2'), // période précédente
];
const CONTACTS: Contact[] = [
  { id: '1', showroom_id: 'a', nom: 'X', fonction: 'F' }, { id: '2', showroom_id: 'a', nom: 'Y', fonction: 'F' },
  { id: '3', showroom_id: 'c', nom: 'Z', fonction: 'F' },
];
const EQUIPE = [
  { user_id: 'u1', nom: 'Amine A', agence: 'Casa Anfa' }, { user_id: 'u2', nom: 'Sara B', agence: 'Rabat Agdal' },
  { user_id: 'u3', nom: 'Omar C', agence: 'Casa Anfa' },
];

describe('cockpit direction', () => {
  const c = calculerCockpit(SHOWROOMS, VISITES, CONTACTS, 30, EQUIPE, NOW);

  it('compare avec la période précédente de même longueur', () => {
    expect(c.precedent).toEqual({ visites_totales: 1, visites_conformes: 1, demonstrations: 1, verbatims: 1 });
    expect(calculerCockpit(SHOWROOMS, VISITES, CONTACTS, null, EQUIPE, NOW).precedent).toBeNull();
    expect(variation(3, 1)).toBe(2);
    expect(variation(3, null)).toBeNull();
  });

  it('trace 12 semaines, la dernière étant la semaine en cours', () => {
    expect(c.semaines).toHaveLength(12);
    expect(c.semaines.at(-1)).toMatchObject({ debut: '2026-12-07', visites: 1, conformes: 1, demos: 2, couverts: 3, sites: 5 });
  });

  it('mesure la qualité : médiane, gestes, motifs, contacts par PDV animé', () => {
    expect(c.qualite.duree_mediane_s).toBe(100);
    expect(c.qualite.gestes[0]).toEqual({ geste: 1, realises: 2, total: 3 });
    expect(c.qualite.motifs).toEqual([{ geste: 1, motif: 'plateau inaccessible', n: 1 }]);
    expect(c.qualite.pdv_animes).toBe(3);
    expect(c.qualite.contacts_par_pdv).toBe(1); // 3 contacts / 3 PDV animés
  });

  it("liste toute l'équipe, y compris les comptes sans visite, et regroupe par agence", () => {
    expect(c.equipe.map((e) => [e.nom, e.visites])).toEqual([['Amine A', 2], ['Sara B', 1], ['Omar C', 0]]);
    const ag = parAgence(c.equipe);
    expect(ag[0]).toMatchObject({ agence: 'Casa Anfa', commerciaux: 2, actifs: 1, visites: 2, conformes: 1 });
  });

  it('ventile par financeur et compte les PDV jamais visités', () => {
    expect(c.financeurs.find((f) => f.cle === 'DAA')).toEqual({ cle: 'DAA', sites: 1, couverts: 1 });
    expect(c.jamais_visites).toBe(2);
    expect(c.top_pdv[0]).toMatchObject({ showroom_id: 'a', visites: 1 });
  });

  it("rédige des points d'attention, les alertes d'abord", () => {
    const p = calculerPilotage(SHOWROOMS, VISITES, 30, NOW);
    const pts = pointsAttention(p, c);
    expect(pts.length).toBeGreaterThan(0);
    expect(pts[0].niveau).not.toBe('positif');
    expect(pts.some((x) => x.titre === 'Objectif de couverture atteint')).toBe(true); // 3 sur 5 = 60 %
    expect(pts.some((x) => x.titre.startsWith('Geste 1'))).toBe(true);
    expect(pts.some((x) => x.titre.includes('compte terrain sans visite'))).toBe(true);
  });
});
