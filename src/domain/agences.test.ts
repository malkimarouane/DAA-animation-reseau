import seed from '../../supabase/seed.sql?raw';
import { describe, expect, it } from 'vitest';
import { AGENCES } from './agences';

describe('liste des agences de la page de connexion', () => {
  it('reprend les 18 agences du référentiel, sans doublon', () => {
    expect(AGENCES).toHaveLength(18);
    expect(new Set(AGENCES.map((a) => a.libelle)).size).toBe(18);
    for (const a of AGENCES) expect(seed).toContain(`'${a.slug}'`);
  });
});
