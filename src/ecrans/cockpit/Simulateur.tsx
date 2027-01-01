// Synthèse › Simulateur des vendeurs : simulations et PDF partagés dans /simu/.
// Compteur anonyme (migration compteur_simulateur) : des totaux, jamais qui simule.
import { useState } from 'react';
import { parJour, parMois, totalPeriode, type Compteurs } from '../../domain/compteur';
import { pluriel } from '../commun';
import { Icone } from '../icones';

const nf = (n: number) => n.toLocaleString('fr-FR');
const fmt = (cle: string, o: Intl.DateTimeFormatOptions) =>
  new Date(`${cle.length === 7 ? `${cle}-01` : cle}T12:00:00Z`).toLocaleDateString('fr-FR', { ...o, timeZone: 'UTC' });
const LIGNES = 7;

export function UsageSimulateur({ c, jours }: { c: Compteurs; jours: number | null }) {
  const [vue, setVue] = useState<'jour' | 'mois'>('jour');
  const [sel, setSel] = useState<string | null>(null);
  const [tout, setTout] = useState(false);
  const total = totalPeriode(c, jours);
  const tranches = vue === 'jour' ? parJour(c) : parMois(c);
  const nom = (cle: string) => (vue === 'jour' ? fmt(cle, { weekday: 'short', day: 'numeric', month: 'short' }) : fmt(cle, { month: 'long', year: 'numeric' }));
  const court = (cle: string) => (vue === 'jour' ? fmt(cle, { day: 'numeric', month: 'short' }) : fmt(cle, { month: 'short', year: '2-digit' }));
  const s = tranches.find((x) => x.cle === sel) ?? tranches[tranches.length - 1];
  const actives = tranches.filter((x) => x.simulations || x.pdf).reverse();
  const H = 110, max = Math.max(4, ...tranches.map((x) => x.simulations));
  const choisir = (v: typeof vue) => { setVue(v); setSel(null); setTout(false); };

  return (
    <>
      <div className="ck-tuiles">
        <div className="ck-tuile">
          <div className="ck-t-h"><span className="ck-t-i"><Icone nom="calcul" taille={17} /></span></div>
          <div className="ck-t-v">{nf(total.simulations)}</div><div className="ck-t-l">simulations faites</div>
        </div>
        <div className="ck-tuile">
          <div className="ck-t-h"><span className="ck-t-i"><Icone nom="document" taille={17} /></span></div>
          <div className="ck-t-v">{nf(total.pdf)}</div><div className="ck-t-l">PDF partagés</div>
        </div>
      </div>
      <div className="ck-carte ck-us">
        <div className="chips seg ck-seg" role="group" aria-label="Détail du simulateur">
          <button className={`chip${vue === 'jour' ? ' on' : ''}`} aria-pressed={vue === 'jour'} onClick={() => choisir('jour')}>Par jour</button>
          <button className={`chip${vue === 'mois' ? ' on' : ''}`} aria-pressed={vue === 'mois'} onClick={() => choisir('mois')}>Par mois</button>
        </div>
        {actives.length === 0 ? (
          <div className="note">{c.jours.length ? 'Aucune simulation sur les 30 derniers jours.' : 'Le compteur démarre : les premières simulations des vendeurs s’afficheront ici.'}</div>
        ) : (
          <>
            <div className="ck-c-t">Simulations, {vue === 'jour' ? '30 derniers jours' : '12 derniers mois'}</div>
            <div className="ck-histo-z">
              {[max, Math.round(max / 2)].map((g) => <div key={g} className="ck-grille" style={{ bottom: `${(g / max) * H}px` }}><span>{g}</span></div>)}
              <div className="ck-barres" style={{ height: H }}>
                {tranches.map((x) => (
                  <button key={x.cle} className={`ck-col${x.cle === s.cle ? ' on' : ''}`} style={{ width: `${100 / tranches.length}%` }}
                    onClick={() => setSel(x.cle)} onMouseEnter={() => setSel(x.cle)}
                    aria-label={`${nom(x.cle)} : ${pluriel(x.simulations, 'simulation')}, ${x.pdf} PDF`}>
                    <span className="ck-pile">{x.simulations > 0
                      ? <span className="ck-b-v" style={{ height: Math.max((x.simulations / max) * H, 3) }} /> : <span className="ck-b-0" />}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="ck-axe"><span>{court(tranches[0].cle)}</span><span>{vue === 'jour' ? 'aujourd’hui' : 'ce mois-ci'}</span></div>
            <div className="ck-lecture"><b>{nom(s.cle)}</b> : <b>{nf(s.simulations)}</b> simulation{s.simulations > 1 ? 's' : ''} · <b>{nf(s.pdf)}</b> PDF</div>
            <table className="ck-us-t">
              <thead><tr><th scope="col">{vue === 'jour' ? 'Jour' : 'Mois'}</th><th scope="col">Simulations</th><th scope="col">PDF</th></tr></thead>
              <tbody>{(tout ? actives : actives.slice(0, LIGNES)).map((x) => (
                <tr key={x.cle}><th scope="row">{nom(x.cle)}</th><td>{nf(x.simulations)}</td><td>{nf(x.pdf)}</td></tr>
              ))}</tbody>
            </table>
            {actives.length > LIGNES && <button className="lien" onClick={() => setTout(!tout)}>{tout ? 'Réduire' : `Voir les ${actives.length - LIGNES} autres`}</button>}
          </>
        )}
      </div>
      <div className="note">Compteur anonyme. Chaque nouveau prix, avance ou profil compte pour une simulation, avec ou sans PDF. Changer seulement la durée ne compte pas. Les PDF partagés ou téléchargés sont comptés, sans confirmation de réception.</div>
    </>
  );
}
