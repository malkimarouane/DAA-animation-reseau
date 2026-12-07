// §8.1 — l'écran d'ouverture n'est pas un tableau de bord : c'est la liste
// des points de vente en retard de passage, triée par ancienneté.

import { useMemo, useState } from 'react';
import { memeJour } from '../domain/reseau';
import type { Reseau } from '../lib/donnees';
import { anciennete, bassin, BandeauSync, enRetard, groupeAffiche, nomShowroom } from './commun';

export function Accueil({ reseau, ville, onDemarrer }: { reseau: Reseau; ville?: string | null; onDemarrer: (id: string) => void }) {
  const [q, setQ] = useState('');
  const maintenant = new Date();

  const lignes = useMemo(() => reseau.showrooms.map((s) => ({ s, j: anciennete(reseau, s) })), [reseau]);
  const chezSoi = new Set(bassin(ville));
  const horsBassin = (v: string) => (chezSoi.size && !chezSoi.has(v) ? 1 : 0);
  const retard = lignes
    .filter((l) => enRetard(l.j))
    // la ville de l'agence d'abord, puis jamais visités, puis du plus ancien au plus récent
    .sort((a, b) => horsBassin(a.s.ville) - horsBassin(b.s.ville)
      || (b.j ?? Infinity) - (a.j ?? Infinity) || a.s.code.localeCompare(b.s.code));
  const aRelancer = retard.filter((l) => !horsBassin(l.s.ville)).length;
  const duJour = reseau.visites.filter((v) => memeJour(v.debut_at, maintenant)).length;

  const recherche = q.trim().toLocaleLowerCase('fr');
  const base = recherche
    ? lignes.filter(({ s }) => `${nomShowroom(s)} ${s.point_de_vente ?? ''} ${groupeAffiche(s)} ${s.ville} ${s.code}`.toLocaleLowerCase('fr').includes(recherche))
    : retard;

  return (
    <>
      <BandeauSync reseau={reseau} />
      <div className="card">
        <div className="ct">Chaque signature est une animation</div>
        <div className="cm">Vous vous déplacez déjà pour faire signer le contrat. Cinq gestes, une quinzaine de minutes, et le passage compte dans la couverture du réseau.</div>
      </div>
      <div className="sect">Aujourd'hui</div>
      <div className="kpis">
        <div className="kpi"><div className="kv">{duJour}</div><div className="kl">visites consignées</div></div>
        <div className="kpi">
          <div className={`kv${aRelancer > 10 ? ' w' : ''}`}>{aRelancer}</div>
          <div className="kl">{chezSoi.size ? `sites de ${ville} sans passage depuis 30 jours` : 'sites sans passage depuis 30 jours'}</div>
        </div>
      </div>
      <div className="sect">Démarrer une visite</div>
      <input className="inp" placeholder="Rechercher une marque, un point de vente, une ville…" value={q}
        onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 9 }} />
      {!recherche && <div className="note" style={{ margin: '0 0 9px' }}>Priorité affichée : les points de vente en retard de passage.</div>}
      {!base.length && <div className="vide">Aucun point de vente ne correspond.</div>}
      {base.slice(0, 12).map(({ s, j }) => (
        <button key={s.id} className="it" onClick={() => onDemarrer(s.id)}>
          <span className={`pt ${enRetard(j) ? 'pt2' : 'pv'}`} />
          <span>
            <span className="itt">{nomShowroom(s)}</span>
            <span className="its">{groupeAffiche(s)} · {s.ville}</span>
          </span>
          <span className="itr"><span className="its">{j === null ? 'jamais visité' : j === 0 ? "aujourd'hui" : `il y a ${j} j`}</span></span>
        </button>
      ))}
    </>
  );
}
