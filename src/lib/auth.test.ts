import { describe, expect, it } from 'vitest';
import { emailDepuisIdentifiant } from './auth';

describe('identifiant de connexion (agence + n° de compte)', () => {
  it('ignore accents, majuscules et ponctuation', () => {
    expect(emailDepuisIdentifiant('Maârif 2', 'd.ma')).toBe('maarif-2@d.ma');
    expect(emailDepuisIdentifiant('  TÉTOUAN av. des FAR 3 ', 'd.ma')).toBe('tetouan-av-des-far-3@d.ma');
    expect(emailDepuisIdentifiant('Laâyoune Dcheira 1', 'd.ma')).toBe('laayoune-dcheira-1@d.ma');
  });
});
