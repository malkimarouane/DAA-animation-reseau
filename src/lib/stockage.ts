// Stockage local IndexedDB — brief §4 (offline-first).
// Wrapper maison, sans dépendance tierce (contrainte §3 : outil bancaire).

import type { Contact, Showroom, VisiteLocale } from '../domain/types';

const NOM_BASE = 'daa-animation';
const VERSION = 1;

type Magasin = 'showrooms' | 'contacts' | 'visites' | 'meta';

let ouverture: Promise<IDBDatabase> | null = null;

function base(): Promise<IDBDatabase> {
  if (!ouverture) {
    ouverture = new Promise((resolve, reject) => {
      const req = indexedDB.open(NOM_BASE, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore('showrooms', { keyPath: 'id' });
        const c = db.createObjectStore('contacts', { keyPath: 'cle' });
        c.createIndex('showroom', 'showroom_id');
        const v = db.createObjectStore('visites', { keyPath: 'id' });
        v.createIndex('sync', 'sync_status');
        v.createIndex('showroom', 'showroom_id');
        db.createObjectStore('meta');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return ouverture;
}

function enPromesse<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function transaction<T>(magasins: Magasin[], mode: IDBTransactionMode, f: (t: IDBTransaction) => Promise<T> | T): Promise<T> {
  const db = await base();
  const t = db.transaction(magasins, mode);
  const fin = new Promise<void>((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
  const r = await f(t);
  await fin;
  return r;
}

// ── référentiel ────────────────────────────────────────────────

type ContactStocke = Contact & { cle: string };

function cleContact(c: Contact): string {
  return `${c.showroom_id}|${c.nom.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr')}`;
}

/** Remplace le référentiel en cache par celui du serveur. */
export async function remplacerReferentiel(showrooms: Showroom[], contacts: Contact[]): Promise<void> {
  await transaction(['showrooms', 'contacts', 'meta'], 'readwrite', (t) => {
    t.objectStore('showrooms').clear();
    t.objectStore('contacts').clear();
    showrooms.forEach((s) => t.objectStore('showrooms').put(s));
    contacts.forEach((c) => t.objectStore('contacts').put({ ...c, cle: cleContact(c) } satisfies ContactStocke));
    t.objectStore('meta').put(new Date().toISOString(), 'referentiel_maj');
  });
}

export async function lireShowrooms(): Promise<Showroom[]> {
  return transaction(['showrooms'], 'readonly', (t) => enPromesse(t.objectStore('showrooms').getAll() as IDBRequest<Showroom[]>));
}

export async function lireContacts(showroom_id?: string): Promise<Contact[]> {
  const l = await transaction(['contacts'], 'readonly', (t) => {
    const s = t.objectStore('contacts');
    return enPromesse((showroom_id ? s.index('showroom').getAll(showroom_id) : s.getAll()) as IDBRequest<ContactStocke[]>);
  });
  return l.map(({ cle: _cle, ...c }) => c);
}

/** RM-09 : ajoute localement les contacts d'une visite, sans doublon. */
export async function fusionnerContacts(contacts: Contact[]): Promise<void> {
  await transaction(['contacts'], 'readwrite', async (t) => {
    const s = t.objectStore('contacts');
    for (const c of contacts) {
      const cle = cleContact(c);
      const existe = await enPromesse(s.get(cle));
      if (!existe) s.put({ ...c, cle } satisfies ContactStocke);
    }
  });
}

// ── visites ────────────────────────────────────────────────────

export async function enregistrerVisiteLocale(v: VisiteLocale): Promise<void> {
  await transaction(['visites'], 'readwrite', (t) => { t.objectStore('visites').put(v); });
}

export async function lireVisites(): Promise<VisiteLocale[]> {
  const l = await transaction(['visites'], 'readonly', (t) => enPromesse(t.objectStore('visites').getAll() as IDBRequest<VisiteLocale[]>));
  return l.sort((a, b) => b.debut_at.localeCompare(a.debut_at));
}

export async function visitesEnAttente(): Promise<VisiteLocale[]> {
  return (await lireVisites()).filter((v) => v.sync_status !== 'synced');
}

/** Fusionne l'historique serveur sans jamais écraser une visite locale non synchronisée. */
export async function fusionnerVisitesServeur(visites: VisiteLocale[]): Promise<void> {
  await transaction(['visites'], 'readwrite', async (t) => {
    const s = t.objectStore('visites');
    for (const v of visites) {
      const locale = (await enPromesse(s.get(v.id))) as VisiteLocale | undefined;
      if (!locale || locale.sync_status === 'synced') s.put(v);
    }
  });
}

// ── méta (derniers passages, horodatages) ─────────────────────

export async function lireMeta<T>(cle: string): Promise<T | undefined> {
  return transaction(['meta'], 'readonly', (t) => enPromesse(t.objectStore('meta').get(cle) as IDBRequest<T | undefined>));
}

export async function ecrireMeta(cle: string, valeur: unknown): Promise<void> {
  await transaction(['meta'], 'readwrite', (t) => { t.objectStore('meta').put(valeur, cle); });
}

/** Vide tout (déconnexion). */
export async function effacerTout(): Promise<void> {
  await transaction(['showrooms', 'contacts', 'visites', 'meta'], 'readwrite', (t) => {
    (['showrooms', 'contacts', 'visites', 'meta'] as Magasin[]).forEach((m) => t.objectStore(m).clear());
  });
}
