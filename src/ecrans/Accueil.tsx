// §8.1 — l'écran d'ouverture n'est pas un tableau de bord : c'est la liste
// des points de vente en retard de passage, triée par ancienneté.

import { useMemo, useState } from 'react';
import { memeJour } from '../domain/reseau';
import type { Showroom } from '../domain/types';
import type { Reseau } from '../lib/donnees';
import { Icone } from './icones';
import { anciennete, bassin, BandeauSync, enRetard, groupeAffiche, nomShowroom } from './commun';

const CLE_VILLE = 'daa-ville-accueil';
const cleePdv = (s: Showroom) => s.point_de_vente ?? s.zone;

export function Accueil({ reseau, ville: villeAgence, onDemarrer }: { reseau: Reseau; ville?: string | null; onDemarrer: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [pdv, setPdv] = useState('');
  const maintenant = new Date();

  // Villes du référentiel, de la plus fournie à la moins fournie
  const villes = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of reseau.showrooms) m.set(s.ville, (m.get(s.ville) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]).map(([v]) => v);
  }, [reseau.showrooms]);
  // par défaut : dernière ville choisie, sinon celle de l'agence (Témara → Rabat)
  const [villeChoisie, setVilleChoisie] = useState(() => localStorage.getItem(CLE_VILLE) ?? '');
  const ville = villes.includes(villeChoisie) ? villeChoisie
    : bassin(villeAgence).find((v) => villes.includes(v)) ?? villes[0] ?? '';
  const choisirVille = (v: string) => { setVilleChoisie(v); setPdv(''); setQ(''); localStorage.setItem(CLE_VILLE, v); };

  const lignes = useMemo(
    () => reseau.showrooms.filter((s) => s.ville === ville).map((s) => ({ s, j: anciennete(reseau, s) })),
    [reseau, ville],
  );
  const pointsDeVente = useMemo(() => {
    const m = new Map<string, string>();
    for (const { s } of lignes) if (!m.has(cleePdv(s))) m.set(cleePdv(s), s.zone);
    return [...m].sort((a, b) => a[0].localeCompare(b[0], 'fr'));
  }, [lignes]);
  const retard = lignes
    .filter((l) => enRetard(l.j))
    // jamais visités d'abord, puis du plus ancien au plus récent
    .sort((a, b) => (b.j ?? Infinity) - (a.j ?? Infinity) || a.s.code.localeCompare(b.s.code));
  const duJour = reseau.visites.filter((v) => memeJour(v.debut_at, maintenant)).length;

  const recherche = q.trim().toLocaleLowerCase('fr');
  const base = pdv
    ? lignes.filter(({ s }) => cleePdv(s) === pdv).sort((a, b) => a.s.marque.localeCompare(b.s.marque, 'fr'))
    : recherche
      ? lignes.filter(({ s }) => `${nomShowroom(s)} ${s.point_de_vente ?? ''} ${groupeAffiche(s)} ${s.code}`.toLocaleLowerCase('fr').includes(recherche))
      : retard;

  return (
    <>
      <BandeauSync reseau={reseau} />
      <div className="sect">Aujourd'hui</div>
      <div className="kpis">
        <div className="kpi">
          <div className="kpi-i"><Icone nom="visite" taille={19} /></div>
          <div className="kv">{duJour}</div><div className="kl">visites consignées</div>
        </div>
        <div className="kpi">
          <div className="kpi-i"><Icone nom="horloge" taille={19} /></div>
          <div className={`kv${retard.length > 10 ? ' w' : ''}`}>{retard.length}</div>
          <div className="kl">{`sites de ${ville} sans passage depuis 30 jours`}</div>
        </div>
      </div>
      <div className="zone">
        <div className="sect">Démarrer une visite</div>
        <div className="champ">
          <label className="lbl" htmlFor="ac-ville"><span className="etape">1</span>Ville</label>
          <select className="inp" id="ac-ville" value={ville} onChange={(e) => choisirVille(e.target.value)}>
            {villes.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>
        <div className="champ">
          <label className="lbl" htmlFor="ac-pdv"><span className="etape">2</span>Point de vente</label>
          <select className="inp" id="ac-pdv" value={pdv} onChange={(e) => { setPdv(e.target.value); setQ(''); }}>
            <option value="">Tous les points de vente ({pointsDeVente.length})</option>
            {pointsDeVente.map(([nom, zone]) => <option key={nom} value={nom}>{zone && zone !== '—' && zone !== nom ? `${nom} — ${zone}` : nom}</option>)}
          </select>
        </div>
        {!pdv && (
          <div className="cherche">
            <Icone nom="recherche" taille={20} />
            <input className="inp" placeholder="Ou rechercher une marque…" value={q} aria-label="Rechercher une marque"
              onChange={(e) => setQ(e.target.value)} />
          </div>
        )}
      </div>
      <div className="sect" style={{ marginTop: 0 }}>
        <span className="etape">3</span>{pdv ? 'Marque visitée' : recherche ? 'Résultats' : 'À visiter en priorité'}
      </div>
      <div className="note" style={{ margin: '-4px 0 12px' }}>
        {pdv ? 'Choisissez la marque visitée pour démarrer.'
          : recherche ? `${base.length} résultat${base.length > 1 ? 's' : ''} à ${ville}.`
            : 'Priorité affichée : les points de vente en retard de passage.'}
      </div>
      {!base.length && <div className="vide">Aucun point de vente ne correspond.</div>}
      {(pdv ? base : base.slice(0, 12)).map(({ s, j }) => (
        <button key={s.id} className="it" onClick={() => onDemarrer(s.id)}>
          <span className="iti"><Icone nom="voiture" /></span>
          <span className="itc">
            <span className="itt">{nomShowroom(s)}</span>
            <span className="its">{s.point_de_vente ? `${s.point_de_vente} · ` : ''}{groupeAffiche(s)}</span>
            <span className={`tag ${enRetard(j) ? 'tt' : 'tv'}`} style={{ marginTop: 6 }}>
              {j === null ? 'Jamais visité' : j === 0 ? "Visité aujourd'hui" : `Dernier passage il y a ${j} j`}
            </span>
          </span>
          <span className="itr"><Icone nom="chevron" /></span>
        </button>
      ))}
    </>
  );
}
