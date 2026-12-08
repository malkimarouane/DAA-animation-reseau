// Crée un compte terrain par l'API Admin (mot de passe de 6 caractères minimum).
// Les comptes à matricule de 4 chiffres (3 par agence) se créent en SQL :
//   select admin.creer_compte('<slug-agence>', <n° 1-3>, '<matricule>');
// (schéma admin, non exposé à l'API ; voir migration agences_comptes).
// Usage (poste d'administration, jamais dans le navigateur) :
//   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node scripts/creer-compte.mjs "Agence Rabat Hassan II" A12345 "Nom Prénom" commercial
import { createClient } from '@supabase/supabase-js';

const [agence, matricule, nom, role = 'commercial'] = process.argv.slice(2);
if (!agence || !matricule || !nom) {
  console.error('Usage : node scripts/creer-compte.mjs "<agence>" <matricule> "<nom>" [commercial|animateur|manager|direction]');
  process.exit(1);
}
const domaine = process.env.VITE_AUTH_DOMAINE ?? 'agences.animation-daa.ma';
const slug = agence.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const email = `${slug}@${domaine}`;

const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { data, error } = await sb.auth.admin.createUser({ email, password: matricule, email_confirm: true });
if (error) { console.error('Création refusée :', error.message); process.exit(1); }
const { error: e2 } = await sb.from('profils').insert({ user_id: data.user.id, nom, agence, matricule, role });
if (e2) { console.error('Profil refusé :', e2.message); process.exit(1); }
console.log(`Compte créé : ${agence} (${email}) — rôle ${role}`);
