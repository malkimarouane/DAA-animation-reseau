// §8.3 — Réseau : filtres ville et statut, accès à la fiche showroom.

import { useState } from 'react';
import type { Reseau as R } from '../lib/donnees';
import { Icone } from './icones';
import { anciennete, BandeauSync, enRetard, groupeAffiche, nomShowroom, pluriel } from './commun';

const STATUTS = ['Tous', 'À relancer', 'Suivis', 'Sans financeur'] as const;

export function Reseau({ reseau, onFiche }: { reseau: R; onFiche: (id: string) => void }) {
  // Villes présentes dans le référentiel, de la plus fournie à la moins fournie
  const parVille = new Map<string, number>();
  for (const s of reseau.showrooms) parVille.set(s.ville, (parVille.get(s.ville) ?? 0) + 1);
  const VILLES = ['Toutes', ...[...parVille].sort((a, b) => b[1] - a[1]).map(([v]) => v)];
  const [ville, setVille] = useState('Toutes');
  const [statut, setStatut] = useState<(typeof STATUTS)[number]>('Tous');

  const liste = reseau.showrooms
    .map((s) => ({ s, j: anciennete(reseau, s) }))
    .filter(({ s, j }) => {
      if (ville !== 'Toutes' && s.ville !== ville) return false;
      if (statut === 'À relancer' && !enRetard(j)) return false;
      if (statut === 'Suivis' && enRetard(j)) return false;
      if (statut === 'Sans financeur' && s.financeur !== 'Aucun') return false;
      return true;
    })
    .sort((a, b) => a.s.code.localeCompare(b.s.code));

  return (
    <>
      <BandeauSync reseau={reseau} />
      <div className="sect">Filtrer</div>
      <div className="chips" style={{ marginBottom: 10 }}>
        {VILLES.map((v) => <button key={v} className={`chip${ville === v ? ' on' : ''}`} onClick={() => setVille(v)}>{v}</button>)}
      </div>
      <div className="chips" style={{ marginBottom: 14 }}>
        {STATUTS.map((v) => <button key={v} className={`chip d${statut === v ? ' on' : ''}`} onClick={() => setStatut(v)}>{v}</button>)}
      </div>
      <div className="note" style={{ margin: '0 0 11px' }}>
        {pluriel(liste.length, 'point')} de vente sur {reseau.showrooms.length}.
      </div>
      {liste.map(({ s, j }) => {
        const c = reseau.contacts.filter((x) => x.showroom_id === s.id).length;
        return (
          <button key={s.id} className="it" onClick={() => onFiche(s.id)}>
            <span className={`pt ${enRetard(j) ? 'pt2' : 'pv'}`} />
            <span className="itc">
              <span className="itt">{nomShowroom(s)}</span>
              <span className="its">{groupeAffiche(s)} · {pluriel(c, 'contact')}{s.financeur === 'Aucun' ? ' · sans financeur' : ''}</span>
            </span>
            <span className="itr"><span className={`tag ${enRetard(j) ? 'tt' : 'tv'}`}>{j === null ? 'jamais' : `${j} j`}</span><Icone nom="chevron" /></span>
          </button>
        );
      })}
    </>
  );
}
