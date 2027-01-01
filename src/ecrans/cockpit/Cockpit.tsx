// Cockpit Direction — trois onglets dédiés au pilotage, à la place de
// Visite / Réseau / Pilotage / Outils (le profil terrain est inchangé).
//   Synthèse   : couverture, indicateurs clés et tendance, objectifs du pilote, points d'attention
//   Couverture : villes, groupes, financeurs, alertes > 30 j, points de vente les plus suivis
//   Équipe     : qualité du protocole, activité des agences, voix du réseau, présence GPS, reporting
// Formules : brief §7 (RPC pilotage) et migration cockpit_direction.

import { useMemo, useState, type ReactNode } from 'react';
import { OBJECTIFS, parAgence, pointsAttention, variation, type Cockpit, type MembreEquipe } from '../../domain/cockpit';
import { PERIODES, pourcentage, type Pilotage } from '../../domain/pilotage';
import { GESTES } from '../../domain/protocole';
import { joursDepuis } from '../../domain/reseau';
import type { NumeroGeste } from '../../domain/types';
import type { DonneesCockpit } from '../../lib/cockpit';
import { dateFR, heureFR, pluriel } from '../commun';
import { Icone, type NomIcone } from '../icones';
import { Alertes, ControlePresence, Export, Rapports } from '../Pilotage';
import { Anneau, BarreObjectif, CourbeCouverture, HistogrammeSemaines, Sparkline } from './graphiques';
import { UsageSimulateur } from './Simulateur';

export type OngletDirection = 'synthese' | 'couverture' | 'equipe';

const nf = (n: number) => n.toLocaleString('fr-FR');
const periodeLibelle = (j: number | null) => j === null ? 'depuis le lancement' : j === 30 ? 'sur 30 jours' : 'sur le trimestre';
const comparaison = (j: number | null) => j === null ? '' : j === 30 ? 'vs 30 j précédents' : 'vs trimestre précédent';

// ─────────────────────────────────────────────────────────────
// Éléments communs
// ─────────────────────────────────────────────────────────────

function Periode({ d }: { d: DonneesCockpit }) {
  return (
    <div className="chips seg ck-seg" role="group" aria-label="Période">
      {PERIODES.map((x) => (
        <button key={x.libelle} className={`chip${d.jours === x.jours ? ' on' : ''}`} onClick={() => d.choisir(x.jours)}>{x.libelle}</button>
      ))}
    </div>
  );
}

function Cadre({ d, titre, sousTitre, children }: { d: DonneesCockpit; titre: string; sousTitre: string; children: (p: Pilotage) => ReactNode }) {
  const p = d.pilotage;
  return (
    <>
      <div className="ck-sur">Cockpit direction</div>
      <div className="titre">{titre}</div>
      <div className="stitre">{sousTitre}</div>
      <Periode d={d} />
      {d.erreur && <div className="al">{d.erreur} <button className="lien" onClick={d.recharger}>Réessayer</button></div>}
      {!p && d.chargement && <Squelette />}
      {p && (
        <div className="ck-corps" style={{ opacity: d.chargement ? 0.6 : 1 }}>
          {d.depuisCache && <div className="sync"><span><b>Hors connexion</b> — chiffres du {dateFR(p.calcule_at)} à {heureFR(p.calcule_at)}</span></div>}
          {children(p)}
          <div className="ck-maj">
            <Icone nom="horloge" taille={15} />Calculé le {dateFR(p.calcule_at)} à {heureFR(p.calcule_at)} · heure de Casablanca
            <button className="lien" onClick={d.recharger}>Actualiser</button>
          </div>
        </div>
      )}
    </>
  );
}

function Squelette() {
  return (
    <div aria-label="Calcul des indicateurs" className="ck-sq">
      <div className="ck-sq-b" style={{ height: 190 }} />
      <div className="kpis"><div className="ck-sq-b" /><div className="ck-sq-b" /><div className="ck-sq-b" /><div className="ck-sq-b" /></div>
    </div>
  );
}

function Section({ titre, icone, droite, children, zone }: { titre: string; icone?: NomIcone; droite?: ReactNode; children: ReactNode; zone?: boolean }) {
  const corps = (
    <>
      <div className="ck-st">
        {icone && <span className="ck-st-i"><Icone nom={icone} taille={16} /></span>}
        <span>{titre}</span>
        {droite && <span className="ck-st-d">{droite}</span>}
      </div>
      {children}
    </>
  );
  return zone ? <div className="zone ck-zone">{corps}</div> : <section className="ck-sec">{corps}</section>;
}

function Delta({ valeur, unite = '', libelle }: { valeur: number | null; unite?: string; libelle: string }) {
  if (valeur === null) return null;
  const cls = valeur > 0 ? 'up' : valeur < 0 ? 'down' : 'eq';
  const signe = valeur > 0 ? '+' : valeur < 0 ? '−' : '±';
  return (
    <span className={`ck-delta ${cls}`} title={libelle}>
      {valeur !== 0 && <Icone nom={valeur > 0 ? 'haut' : 'bas'} taille={12} />}
      {signe}{nf(Math.abs(valeur))}{unite}
    </span>
  );
}

function Vide({ icone, titre, texte }: { icone: NomIcone; titre: string; texte: string }) {
  return (
    <div className="ck-vide">
      <span className="ck-vide-i"><Icone nom={icone} taille={22} /></span>
      <div className="ck-vide-t">{titre}</div>
      <div className="ck-vide-x">{texte}</div>
    </div>
  );
}

const base = (p: Pilotage, c: Cockpit | null) =>
  p.visites_totales === 0 && (c ? c.jamais_visites >= p.reseau.sites && c.semaines.every((s) => s.visites === 0) : p.reseau.couverts === 0);

// ─────────────────────────────────────────────────────────────
// 1. SYNTHÈSE
// ─────────────────────────────────────────────────────────────

function Heros({ p, c }: { p: Pilotage; c: Cockpit | null }) {
  const cov = pourcentage(p.reseau.couverts, p.reseau.sites);
  const manque = Math.max(0, Math.ceil((OBJECTIFS.couverture / 100) * p.reseau.sites) - p.reseau.couverts);
  const tauxConf = pourcentage(p.visites_conformes, p.visites_totales);
  const semaines = c?.semaines ?? [];
  const avant = semaines.length > 4 ? semaines[semaines.length - 5] : null;
  const dCov = avant && avant.sites ? cov - Math.round((avant.couverts / avant.sites) * 100) : null;
  return (
    <div className="ck-heros">
      <div className="ck-h-top">
        <Anneau valeur={cov} objectif={OBJECTIFS.couverture} depart={OBJECTIFS.couvertureDepart} />
        <div className="ck-h-txt">
          <div className="ck-h-l">Couverture du réseau</div>
          <div className="ck-h-v"><b>{nf(p.reseau.couverts)}</b> / {nf(p.reseau.sites)}</div>
          <div className="ck-h-s">points de vente animés dans les 30 derniers jours</div>
          {dCov !== null && dCov !== 0 && (
            <div className={`ck-h-d ${dCov > 0 ? 'up' : 'down'}`}><Icone nom={dCov > 0 ? 'haut' : 'bas'} taille={12} />{dCov > 0 ? '+' : '−'}{Math.abs(dCov)} pts en 4 semaines</div>
          )}
        </div>
      </div>
      <div className="ck-h-leg">
        <span><i className="dep" />Départ étude {OBJECTIFS.couvertureDepart} %</span>
        <span><i className="obj" />Objectif pilote {OBJECTIFS.couverture} %</span>
      </div>
      <div className="ck-h-bas">
        <div><b>{manque > 0 || !p.reseau.couverts ? nf(manque) : '✓'}</b><span>{manque > 0 || !p.reseau.couverts ? 'PDV à animer pour 50 %' : 'objectif atteint'}</span></div>
        <div><b>{p.visites_totales ? `${tauxConf} %` : '—'}</b><span>visites conformes</span></div>
        <div><b>{nf(c?.jamais_visites ?? p.alertes.filter((a) => a.type === 'sans_passage_30j' && !a.derniere_visite).length)}</b><span>jamais visités</span></div>
      </div>
    </div>
  );
}

function Tuile({ icone, valeur, libelle, delta, serie, d }: { icone: NomIcone; valeur: number; libelle: string; delta: number | null; serie?: number[]; d: DonneesCockpit }) {
  return (
    <div className="ck-tuile">
      <div className="ck-t-h"><span className="ck-t-i"><Icone nom={icone} taille={17} /></span>{(valeur > 0 || (delta ?? 0) !== 0) && <Delta valeur={delta} libelle={comparaison(d.jours)} />}</div>
      <div className="ck-t-v">{nf(valeur)}</div>
      <div className="ck-t-l">{libelle}</div>
      {serie && <Sparkline valeurs={serie} />}
    </div>
  );
}

function Objectifs({ p, c }: { p: Pilotage; c: Cockpit | null }) {
  const cov = pourcentage(p.reseau.couverts, p.reseau.sites);
  const q = c?.qualite;
  const lignes: { l: string; v: string; cible: string; pct: number; ok: boolean | null; obj?: number }[] = [
    { l: 'Couverture à 30 jours', v: `${cov} %`, cible: '50 %', pct: cov, obj: OBJECTIFS.couverture, ok: p.reseau.couverts ? cov >= OBJECTIFS.couverture : null },
    {
      l: 'Temps médian de saisie', v: q?.duree_mediane_s != null ? `${Math.round(q.duree_mediane_s)} s` : '—', cible: '< 120 s',
      pct: q?.duree_mediane_s != null ? (q.duree_mediane_s / 180) * 100 : 0, obj: (120 / 180) * 100,
      ok: q?.duree_mediane_s != null ? q.duree_mediane_s <= OBJECTIFS.dureeMaxS : null,
    },
    {
      l: 'Contacts par PDV animé', v: q?.contacts_par_pdv != null ? q.contacts_par_pdv.toLocaleString('fr-FR') : '—', cible: '≥ 2',
      pct: q?.contacts_par_pdv != null ? (q.contacts_par_pdv / 3) * 100 : 0, obj: (2 / 3) * 100,
      ok: q?.contacts_par_pdv != null ? q.contacts_par_pdv >= OBJECTIFS.contactsParPdv : null,
    },
    {
      l: 'Verbatims sur 30 jours', v: q ? nf(q.verbatims_30j) : '—', cible: '≥ 40',
      pct: q ? (q.verbatims_30j / 60) * 100 : 0, obj: (40 / 60) * 100, ok: q && q.verbatims_30j > 0 ? q.verbatims_30j >= OBJECTIFS.verbatimsMois : null,
    },
  ];
  return (
    <div className="ck-carte">
      {lignes.map((x) => (
        <div key={x.l} className="ck-obj-l">
          <div className="ck-obj-h">
            <span className={`ck-etat ${x.ok === null ? 'n' : x.ok ? 'ok' : 'ko'}`}>{x.ok ? <Icone nom="coche" taille={13} /> : null}</span>
            <span className="ck-obj-n">{x.l}</span>
            <span className="ck-obj-v"><b>{x.v}</b> <em>cible {x.cible}</em></span>
          </div>
          <BarreObjectif pct={x.pct} objectif={x.obj} alerte={x.ok === false && x.l.startsWith('Temps')} />
        </div>
      ))}
      <div className="note" style={{ marginTop: 4 }}>Cibles du brief (§2 « Définition du succès »), à atteindre trois mois après le déploiement.</div>
    </div>
  );
}

function Attention({ p, c }: { p: Pilotage; c: Cockpit | null }) {
  const pts = pointsAttention(p, c);
  if (!pts.length) return null;
  const ic: Record<string, NomIcone> = { alerte: 'alerte', vigilance: 'horloge', positif: 'coche' };
  return (
    <div className="ck-att">
      {pts.map((x) => (
        <div key={x.titre} className={`ck-att-l ${x.niveau}`}>
          <span className="ck-att-i"><Icone nom={ic[x.niveau]} taille={16} /></span>
          <span><b>{x.titre}</b><span>{x.detail}</span></span>
        </div>
      ))}
    </div>
  );
}

export function Synthese({ d }: { d: DonneesCockpit }) {
  return (
    <Cadre d={d} titre="Synthèse du réseau" sousTitre="L'essentiel de l'animation en un coup d'œil : couverture, activité, objectifs.">
      {(p) => {
        const c = d.cockpit;
        const pr = c?.precedent;
        const s = c?.semaines ?? [];
        const vierge = base(p, c);
        return (
          <>
            {vierge && (
              <div className="ck-lancement">
                <div className="ck-l-badge">Prêt pour le lancement</div>
                <div className="ck-l-t">Aucune visite consignée pour l'instant</div>
                <div className="ck-l-x">
                  Le cockpit se remplit en temps réel dès la première visite synchronisée par le terrain.
                  Référentiel suivi : <b>{nf(p.reseau.sites)} points de vente</b> dans <b>{p.par_ville.length} villes</b> et <b>{p.par_groupe.length} groupes</b>.
                </div>
              </div>
            )}
            <Heros p={p} c={c} />
            <div className="ck-st ck-st-m"><span>Activité {periodeLibelle(d.jours)}</span>{d.jours !== null && <span className="ck-st-d">{comparaison(d.jours)}</span>}</div>
            <div className="ck-tuiles">
              <Tuile d={d} icone="visite" valeur={p.visites_totales} libelle="visites consignées" delta={variation(p.visites_totales, pr?.visites_totales)} serie={s.map((x) => x.visites)} />
              <Tuile d={d} icone="coche" valeur={p.visites_conformes} libelle="visites conformes (5 gestes)" delta={variation(p.visites_conformes, pr?.visites_conformes)} serie={s.map((x) => x.conformes)} />
              <Tuile d={d} icone="calcul" valeur={p.demonstrations} libelle="démonstrations du simulateur" delta={variation(p.demonstrations, pr?.demonstrations)} serie={s.map((x) => x.demos)} />
              <Tuile d={d} icone="message" valeur={p.verbatims} libelle="verbatims collectés" delta={variation(p.verbatims, pr?.verbatims)} serie={s.map((x) => x.verbatims)} />
            </div>

            <Section titre="Simulateur des vendeurs" icone="calcul" droite={periodeLibelle(d.jours)}>
              {d.compteurs ? <UsageSimulateur c={d.compteurs} jours={d.jours} />
                : <div className="note">Disponible une fois le compteur installé sur le serveur.</div>}
            </Section>

            {s.length > 1 && (
              <Section titre="Tendance sur 12 semaines" icone="pilotage">
                <div className="ck-carte"><HistogrammeSemaines semaines={s} /></div>
                <div className="ck-carte">
                  <div className="ck-c-t">Couverture en fin de semaine</div>
                  <CourbeCouverture semaines={s} objectif={OBJECTIFS.couverture} />
                </div>
              </Section>
            )}

            <Section titre="Objectifs du pilote" icone="position" zone>
              <Objectifs p={p} c={c} />
            </Section>

            <Section titre="Points d'attention" icone="alerte">
              {vierge
                ? <Vide icone="coche" titre="Rien à signaler" texte="Les constats prioritaires (villes en retard, passages non tenus, gestes négligés) s'afficheront ici automatiquement." />
                : <Attention p={p} c={c} />}
            </Section>
            {!c && <div className="note">Tendance, comparaison et qualité détaillée : disponibles une fois la fonction « cockpit » installée sur le serveur.</div>}
          </>
        );
      }}
    </Cadre>
  );
}

// ─────────────────────────────────────────────────────────────
// 2. COUVERTURE
// ─────────────────────────────────────────────────────────────

type Axe = 'ville' | 'groupe' | 'financeur';

function Classement({ lignes, activite, max = 8 }: { lignes: { cle: string; sites: number; couverts: number }[]; activite?: Map<string, number>; max?: number }) {
  const [tout, setTout] = useState(false);
  const vues = tout ? lignes : lignes.slice(0, max);
  return (
    <div className="ck-carte ck-cl">
      {vues.map((x, i) => {
        const p = pourcentage(x.couverts, x.sites);
        const a = activite?.get(x.cle);
        return (
          <div key={x.cle} className="ck-cl-l">
            <span className="ck-rang">{i + 1}</span>
            <div className="ck-cl-c">
              <div className="ck-cl-h">
                <b>{x.cle}</b>
                <span><b className={p < OBJECTIFS.couvertureDepart ? 'lo' : p >= OBJECTIFS.couverture ? 'ok' : ''}>{p} %</b> · {x.couverts}/{x.sites}</span>
              </div>
              <BarreObjectif pct={p} objectif={OBJECTIFS.couverture} />
              {a !== undefined && <div className="ck-cl-s">{pluriel(a, 'visite')} sur la période</div>}
            </div>
          </div>
        );
      })}
      {lignes.length > max && <button className="lien" onClick={() => setTout(!tout)}>{tout ? 'Réduire' : `Voir les ${lignes.length - max} autres`}</button>}
      <div className="ck-cl-leg"><span className="ck-bo-o-leg" />objectif 50 % · trié par nombre de points de vente</div>
    </div>
  );
}

const FINANCEURS: Record<string, string> = { DAA: 'DAR AL AMANE installé', Captive: 'Captive constructeur', Concurrent: 'Concurrent installé', Aucun: 'Aucun financeur' };

export function Couverture({ d, onFiche }: { d: DonneesCockpit; onFiche: (id: string) => void }) {
  const [axe, setAxe] = useState<Axe>('ville');
  return (
    <Cadre d={d} titre="Couverture du réseau" sousTitre="Où le réseau est animé, où il décroche, et quels points de vente relancer en priorité.">
      {(p) => {
        const c = d.cockpit;
        const act = new Map((c?.activite_ville ?? []).map((x) => [x.cle, x.visites]));
        const sans = p.alertes.filter((a) => a.type === 'sans_passage_30j').length;
        const rdv = p.alertes.filter((a) => a.type === 'rdv_echu').length;
        const lignes = axe === 'ville' ? p.par_ville : axe === 'groupe' ? p.par_groupe
          : (c?.financeurs ?? []).map((f) => ({ ...f, cle: FINANCEURS[f.cle] ?? f.cle }));
        return (
          <>
            <div className="ck-bandeau">
              <div><b>{pourcentage(p.reseau.couverts, p.reseau.sites)} %</b><span>couverture</span></div>
              <div><b className={sans ? 'lo' : ''}>{nf(sans)}</b><span>sans passage &gt; 30 j</span></div>
              <div><b className={rdv ? 'lo' : ''}>{nf(rdv)}</b><span>passages non tenus</span></div>
            </div>

            <Section titre="Classement de la couverture" icone="ville">
              <div className="chips seg ck-seg" role="group" aria-label="Ventilation">
                <button className={`chip${axe === 'ville' ? ' on' : ''}`} onClick={() => setAxe('ville')}>Villes</button>
                <button className={`chip${axe === 'groupe' ? ' on' : ''}`} onClick={() => setAxe('groupe')}>Groupes</button>
                <button className={`chip${axe === 'financeur' ? ' on' : ''}`} onClick={() => setAxe('financeur')} disabled={!c}>Financeurs</button>
              </div>
              {lignes.length ? <Classement key={axe} lignes={lignes} activite={axe === 'ville' ? act : undefined} />
                : <Vide icone="ville" titre="Ventilation indisponible" texte="Aucun point de vente actif dans ce périmètre." />}
            </Section>

            <Section titre="Points de vente à relancer" icone="alerte" zone>
              <Alertes alertes={p.alertes} onFiche={onFiche} />
            </Section>

            <Section titre="Les plus suivis sur la période" icone="magasin">
              {c && c.top_pdv.length ? (
                <div className="ck-carte ck-top">
                  {c.top_pdv.map((x, i) => (
                    <button key={x.showroom_id} className="ck-top-l" onClick={() => onFiche(x.showroom_id)}>
                      <span className="ck-rang">{i + 1}</span>
                      <span className="itc"><span className="itt">{x.nom}</span><span className="its">{x.ville}</span></span>
                      <span className="tag tv">{pluriel(x.visites, 'visite')}</span>
                      <Icone nom="chevron" />
                    </button>
                  ))}
                </div>
              ) : <Vide icone="magasin" titre="Pas encore de classement" texte="Les points de vente les plus visités de la période apparaîtront ici." />}
            </Section>
          </>
        );
      }}
    </Cadre>
  );
}

// ─────────────────────────────────────────────────────────────
// 3. ÉQUIPE & QUALITÉ
// ─────────────────────────────────────────────────────────────

function Qualite({ p, c }: { p: Pilotage; c: Cockpit }) {
  const q = c.qualite;
  const conf = pourcentage(p.visites_conformes, p.visites_totales);
  if (!q.gestes.length) {
    return <Vide icone="visite" titre="Aucune visite sur la période" texte="Taux de réalisation de chaque geste, motifs d'empêchement et durée de saisie s'afficheront ici." />;
  }
  return (
    <>
      <div className="ck-bandeau">
        <div><b>{conf} %</b><span>conformité</span></div>
        <div><b className={q.duree_mediane_s != null && q.duree_mediane_s > OBJECTIFS.dureeMaxS ? 'lo' : ''}>{q.duree_mediane_s != null ? `${Math.round(q.duree_mediane_s)} s` : '—'}</b><span>saisie médiane</span></div>
        <div><b>{q.contacts_par_pdv != null ? q.contacts_par_pdv.toLocaleString('fr-FR') : '—'}</b><span>contacts / PDV</span></div>
      </div>
      <div className="ck-carte">
        <div className="ck-c-t">Réalisation des 5 gestes</div>
        {q.gestes.map((g) => {
          const pc = pourcentage(g.realises, g.total);
          return (
            <div key={g.geste} className="ck-geste">
              <span className="ck-g-n">{g.geste}</span>
              <div className="ck-cl-c">
                <div className="ck-cl-h"><b>{GESTES[g.geste as NumeroGeste]?.titre ?? `Geste ${g.geste}`}</b><span><b>{pc} %</b> · {g.realises}/{g.total}</span></div>
                <BarreObjectif pct={pc} />
              </div>
            </div>
          );
        })}
      </div>
      {q.motifs.length > 0 && (
        <div className="ck-carte">
          <div className="ck-c-t">Pourquoi un geste n'est pas réalisé</div>
          {q.motifs.map((m) => (
            <div key={`${m.geste}-${m.motif}`} className="ck-motif"><span className="tag tg">Geste {m.geste}</span><span>{m.motif}</span><b>{m.n}</b></div>
          ))}
        </div>
      )}
    </>
  );
}

function Agences({ equipe }: { equipe: MembreEquipe[] }) {
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [tout, setTout] = useState(false);
  const agences = useMemo(() => parAgence(equipe), [equipe]);
  const max = Math.max(1, ...agences.map((a) => a.visites));
  const actifs = equipe.filter((e) => e.visites > 0).length;
  if (!agences.length) return <Vide icone="contact" titre="Aucun compte terrain" texte="L'activité des agences s'affichera ici." />;
  const vues = tout ? agences : agences.slice(0, 8);
  return (
    <>
      <div className="note" style={{ marginTop: 0, marginBottom: 10 }}>
        <b>{actifs}</b> commerciaux actifs sur <b>{equipe.length}</b> comptes terrain · touchez une agence pour le détail.
      </div>
      <div className="ck-carte ck-ag">
        {vues.map((a, i) => {
          const ouvert = ouverte === a.agence;
          return (
            <div key={a.agence} className={`ck-ag-b${ouvert ? ' on' : ''}`}>
              <button className="ck-ag-l" onClick={() => setOuverte(ouvert ? null : a.agence)} aria-expanded={ouvert}>
                <span className="ck-rang">{i + 1}</span>
                <span className="ck-cl-c">
                  <span className="ck-cl-h"><b>{a.agence}</b><span><b>{a.visites}</b> visite{a.visites > 1 ? 's' : ''}</span></span>
                  <span className="ck-ag-bar"><span style={{ width: `${(a.visites / max) * 100}%` }}><i style={{ width: `${pourcentage(a.conformes, a.visites)}%` }} /></span></span>
                  <span className="ck-cl-s">{a.actifs}/{a.commerciaux} actifs · {a.visites ? `${pourcentage(a.conformes, a.visites)} % conformes · ${pourcentage(a.presents, a.visites)} % présence GPS` : 'aucune visite'}</span>
                </span>
                <Icone nom={ouvert ? 'haut' : 'bas'} taille={18} />
              </button>
              {ouvert && (
                <div className="ck-ag-d">
                  {equipe.filter((e) => e.agence === a.agence).map((e) => {
                    const j = joursDepuis(e.derniere);
                    return (
                      <div key={e.user_id} className="ck-ag-m">
                        <span className="ck-av">{e.nom.split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase()}</span>
                        <span className="itc"><span className="itt">{e.nom}</span>
                          <span className="its">{j === null ? 'aucune visite' : j === 0 ? "dernière visite aujourd'hui" : `dernière visite il y a ${j} j`}</span></span>
                        <span className="ck-ag-n"><b>{e.visites}</b>{e.visites ? <em>{pourcentage(e.conformes, e.visites)} % conf.</em> : null}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
        {agences.length > 8 && <button className="lien" onClick={() => setTout(!tout)}>{tout ? 'Réduire' : `Voir les ${agences.length - 8} autres agences`}</button>}
        <div className="ck-legende" style={{ marginTop: 8 }}><span><i className="ck-pt-v" />Conformes</span><span><i className="ck-pt-s" />Partielles</span></div>
      </div>
    </>
  );
}

function Voix({ p, c }: { p: Pilotage; c: Cockpit | null }) {
  const [tout, setTout] = useState(false);
  const max = Math.max(1, ...p.attentes.map((a) => a.citations));
  const vb = c?.verbatims_recents ?? [];
  if (!p.attentes.length && !vb.length) {
    return <Vide icone="message" titre="Aucun verbatim sur la période" texte="Les attentes exprimées par les conseillers et leurs mots exacts remonteront ici." />;
  }
  return (
    <>
      {p.attentes.length > 0 && (
        <div className="ck-carte">
          <div className="ck-c-t">Attentes les plus citées</div>
          {p.attentes.map((a) => (
            <div key={a.attente} className="ck-att-b">
              <span>{a.attente}</span>
              <span className="ck-att-bar"><i style={{ width: `${(a.citations / max) * 100}%` }} /></span>
              <b>{a.citations}</b>
            </div>
          ))}
        </div>
      )}
      {(tout ? vb : vb.slice(0, 3)).map((v, i) => (
        <div key={i} className="ck-vb">
          <div className="ck-vb-q">« {v.contenu} »</div>
          <div className="ck-vb-m">{v.lieu} · {v.ville} · {dateFR(v.created_at)}</div>
          {v.attentes.length > 0 && <div className="ck-vb-t">{v.attentes.map((a) => <span key={a} className="tag to">{a}</span>)}</div>}
        </div>
      ))}
      {vb.length > 3 && <button className="lien" onClick={() => setTout(!tout)}>{tout ? 'Réduire' : `Lire les ${vb.length - 3} autres verbatims`}</button>}
    </>
  );
}

export function Equipe({ d }: { d: DonneesCockpit }) {
  return (
    <Cadre d={d} titre="Équipe et qualité" sousTitre="Qui anime le réseau, avec quelle rigueur, et ce que le terrain fait remonter.">
      {(p) => {
        const c = d.cockpit;
        return (
          <>
            <Section titre="Qualité du protocole" icone="visite">
              {c ? <Qualite p={p} c={c} /> : <div className="note">Disponible une fois la fonction « cockpit » installée sur le serveur.</div>}
            </Section>
            <Section titre="Activité des agences" icone="contact" zone>
              {c ? <Agences equipe={c.equipe} /> : <div className="note">Disponible une fois la fonction « cockpit » installée sur le serveur.</div>}
            </Section>
            <Section titre="Voix du réseau" icone="message">
              <Voix p={p} c={c} />
            </Section>
            <Section titre="Contrôle de présence GPS" icone="position" zone>
              <ControlePresence jours={d.jours} />
            </Section>
            <Section titre="Reporting direction" icone="export">
              <Export />
              <div className="ck-st" style={{ marginTop: 22 }}><span className="ck-st-i"><Icone nom="document" taille={16} /></span><span>Rapports mensuels automatiques</span></div>
              <Rapports />
            </Section>
          </>
        );
      }}
    </Cadre>
  );
}
