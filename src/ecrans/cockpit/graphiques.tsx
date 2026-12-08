// Graphiques du cockpit Direction, en SVG pur (aucune dépendance).
// Marques fines, axes discrets, une seule échelle par graphique, valeurs au
// toucher. Couleurs de la charte v2.0 : vert = réalisé / conforme, orange =
// jauge principale, sable = partiel ou reste à faire, rouge = alerte seule.

import { useState } from 'react';
import type { Semaine } from '../../domain/cockpit';

const fmtSem = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Anneau de couverture : arc orange, repères « départ » et « objectif ». */
export function Anneau({ valeur, objectif, depart, taille = 148 }: { valeur: number; objectif: number; depart: number; taille?: number }) {
  const e = 13, r = (taille - e) / 2 - 6, c = 2 * Math.PI * r, cx = taille / 2;
  const v = Math.max(0, Math.min(100, valeur));
  const repere = (p: number, cls: string) => {
    const a = (p / 100) * 2 * Math.PI - Math.PI / 2;
    const r1 = r - e / 2 - 3, r2 = r + e / 2 + 3;
    return <line className={cls} x1={cx + r1 * Math.cos(a)} y1={cx + r1 * Math.sin(a)} x2={cx + r2 * Math.cos(a)} y2={cx + r2 * Math.sin(a)} />;
  };
  return (
    <svg className="ck-anneau" width={taille} height={taille} viewBox={`0 0 ${taille} ${taille}`} role="img"
      aria-label={`Couverture ${v} %, objectif ${objectif} %`}>
      <circle cx={cx} cy={cx} r={r} className="ck-an-fond" strokeWidth={e} fill="none" />
      <circle cx={cx} cy={cx} r={r} className="ck-an-arc" strokeWidth={e} fill="none" strokeLinecap="round"
        strokeDasharray={`${(v / 100) * c} ${c}`} transform={`rotate(-90 ${cx} ${cx})`} style={{ opacity: v === 0 ? 0 : 1 }} />
      {repere(depart, 'ck-an-dep')}
      {repere(objectif, 'ck-an-obj')}
      <text x={cx} y={cx + 4} textAnchor="middle" className="ck-an-v">{v}<tspan className="ck-an-pc" dx="2">%</tspan></text>
      <text x={cx} y={cx + 24} textAnchor="middle" className="ck-an-l">à 30 jours</text>
    </svg>
  );
}

/** Courbe miniature des 12 dernières semaines. */
export function Sparkline({ valeurs, largeur = 120, hauteur = 30 }: { valeurs: number[]; largeur?: number; hauteur?: number }) {
  if (valeurs.length < 2) return null;
  const max = Math.max(1, ...valeurs);
  const pas = largeur / (valeurs.length - 1);
  const y = (v: number) => hauteur - 3 - (v / max) * (hauteur - 8);
  const pts = valeurs.map((v, i) => `${(i * pas).toFixed(1)},${y(v).toFixed(1)}`);
  const vide = valeurs.every((v) => v === 0);
  return (
    <svg className={`ck-spark${vide ? ' vide' : ''}`} width="100%" height={hauteur} viewBox={`-3 0 ${largeur + 6} ${hauteur}`} preserveAspectRatio="none" aria-hidden="true">
      {!vide && <path className="ck-spark-a" d={`M0,${hauteur} L${pts.join(' L')} L${largeur},${hauteur} Z`} />}
      <polyline className="ck-spark-l" points={pts.join(' ')} fill="none" vectorEffect="non-scaling-stroke" />
      {!vide && <circle className="ck-spark-p" cx={largeur} cy={y(valeurs.at(-1)!)} r={3} />}
    </svg>
  );
}

/** Visites par semaine : conformes (vert) empilées sous les partielles (sable). Toucher une barre affiche ses valeurs. */
export function HistogrammeSemaines({ semaines }: { semaines: Semaine[] }) {
  const [sel, setSel] = useState(semaines.length - 1);
  const max = Math.max(4, ...semaines.map((s) => s.visites));
  const H = 120, W = 100 / semaines.length;
  const s = semaines[sel] ?? semaines.at(-1);
  const vide = semaines.every((x) => x.visites === 0);
  const grad = [max, Math.round(max / 2)];
  return (
    <div className="ck-histo">
      <div className="ck-legende">
        <span><i className="ck-pt-v" />Conformes</span><span><i className="ck-pt-s" />Partielles</span>
      </div>
      <div className="ck-histo-z">
        {grad.map((g) => <div key={g} className="ck-grille" style={{ bottom: `${(g / max) * H}px` }}><span>{g}</span></div>)}
        <div className="ck-barres" style={{ height: H }}>
          {semaines.map((x, i) => {
            const hc = (x.conformes / max) * H, hp = ((x.visites - x.conformes) / max) * H;
            return (
              <button key={x.debut} className={`ck-col${i === sel ? ' on' : ''}`} style={{ width: `${W}%` }} onClick={() => setSel(i)}
                aria-label={`Semaine du ${fmtSem(x.debut)} : ${x.visites} visites dont ${x.conformes} conformes`}>
                <span className="ck-pile">
                  {hp > 0 && <span className="ck-b-s" style={{ height: Math.max(hp, 3) }} />}
                  {hc > 0 && <span className="ck-b-v" style={{ height: Math.max(hc, 3) }} />}
                  {x.visites === 0 && <span className="ck-b-0" />}
                </span>
              </button>
            );
          })}
        </div>
        {vide && <div className="ck-histo-vide">Les barres apparaîtront avec les premières visites.</div>}
      </div>
      <div className="ck-axe"><span>{fmtSem(semaines[0].debut)}</span><span>cette semaine</span></div>
      {s && !vide && (
        <div className="ck-lecture">
          Semaine du <b>{fmtSem(s.debut)}</b> : <b>{s.visites}</b> visite{s.visites > 1 ? 's' : ''}, dont <b>{s.conformes}</b> conforme{s.conformes > 1 ? 's' : ''}
          {' · '}{s.demos} démo{s.demos > 1 ? 's' : ''} · {s.verbatims} verbatim{s.verbatims > 1 ? 's' : ''}
        </div>
      )}
    </div>
  );
}

/** Couverture RM-06 en fin de semaine, en %, avec la ligne d'objectif. */
export function CourbeCouverture({ semaines, objectif }: { semaines: Semaine[]; objectif: number }) {
  const W = 300, H = 96, m = 6;
  const vals = semaines.map((s) => (s.sites ? (s.couverts / s.sites) * 100 : 0));
  const max = Math.max(objectif + 10, ...vals);
  const x = (i: number) => m + (i * (W - 2 * m)) / (vals.length - 1);
  const y = (v: number) => H - 4 - (v / max) * (H - 14);
  const pts = vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  const der = vals.at(-1) ?? 0;
  return (
    <div className="ck-courbe">
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Couverture en fin de semaine, ${Math.round(der)} % cette semaine`}>
        <line x1={m} x2={W - m} y1={y(objectif)} y2={y(objectif)} className="ck-obj" />
        <text x={m} y={y(objectif) - 5} textAnchor="start" className="ck-obj-t">objectif {objectif} %</text>
        <path d={`M${x(0)},${H - 4} L${pts.join(' L')} L${x(vals.length - 1)},${H - 4} Z`} className="ck-cb-a" />
        <polyline points={pts.join(' ')} className="ck-cb-l" fill="none" />
        <circle cx={x(vals.length - 1)} cy={y(der)} r={4.5} className="ck-cb-p" />
      </svg>
      <div className="ck-axe"><span>{fmtSem(semaines[0].debut)}</span><span>aujourd'hui · {Math.round(der)} %</span></div>
    </div>
  );
}

/** Barre horizontale avec repère d'objectif (trait vertical vert foncé). */
export function BarreObjectif({ pct, objectif, alerte }: { pct: number; objectif?: number; alerte?: boolean }) {
  return (
    <div className="ck-bo">
      <div className={`ck-bo-f${alerte ? ' lo' : ''}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
      {objectif !== undefined && <div className="ck-bo-o" style={{ left: `${objectif}%` }} />}
    </div>
  );
}
