import { describe, expect, it } from 'vitest';
import type { VisiteLocale } from '../domain/types';
import { enregistrerVisiteLocale, fusionnerContacts, fusionnerVisitesServeur, lireContacts, lireVisites, visitesEnAttente } from './stockage';

const v = (id: string, statut: VisiteLocale['sync_status'], conforme = true): VisiteLocale => ({
  id, showroom_id: 's1', user_id: 'u1', debut_at: '2026-12-07T09:00:00Z', fin_at: '2026-12-07T09:02:00Z',
  motif: 'signature', conforme, presence_geo: false, distance_m: null, gestes: [], sync_status: statut, tentatives: 0,
});

describe('file hors ligne', () => {
  it('conserve les visites pending et ne les écrase jamais par la version serveur', async () => {
    await enregistrerVisiteLocale(v('a', 'pending', true));
    await fusionnerVisitesServeur([{ ...v('a', 'synced', false) }, v('b', 'synced')]);
    const toutes = await lireVisites();
    expect(toutes.find((x) => x.id === 'a')?.conforme).toBe(true);
    expect(toutes.find((x) => x.id === 'a')?.sync_status).toBe('pending');
    expect((await visitesEnAttente()).map((x) => x.id)).toEqual(['a']);
  });
  it('RM-09 : fusionne les contacts par nom normalisé', async () => {
    await fusionnerContacts([{ id: null, showroom_id: 's9', nom: 'Hind Alaoui', fonction: 'Chef des ventes' }]);
    await fusionnerContacts([{ id: null, showroom_id: 's9', nom: ' hind  ALAOUI', fonction: 'Conseiller commercial' }]);
    expect(await lireContacts('s9')).toHaveLength(1);
  });
});
