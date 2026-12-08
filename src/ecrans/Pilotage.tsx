// §8.4 — Pilotage : réservé aux rôles manager et direction (RM-11).
// Sélecteur de période, quatre indicateurs clés, couverture par ville et par
// groupe, attentes les plus citées, alertes, export CSV mensuel.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { joursDepuis } from '../domain/reseau';
import {
  moisExport, PERIODES, pourcentage, SEUIL_COUVERTURE_BAS, type AlertePilotage, type Barre, type Pilotage as P,
} from '../domain/pilotage';
import { chargerPilotage, exporterVisites, listerRapports, telecharger, telechargerRapport, type RapportMensuel } from '../lib/pilotage';
import { dateFR, heureFR, pluriel } from './commun';

const CLE_PERIODE = 'daa-pilotage-periode';
const PAS_ALERTES = 10;
const GROUPES_VISIBLES = 8;

function Barres({ lignes, max }: { lignes: Barre[]; max?: number }) {
  const [tout, setTout] = useState(false);
  const vues = max && !tout ? lignes.slice(0, max) : lignes;
  return (
    <>
      {vues.map((x) => {
        const p = pourcentage(x.couverts, x.sites);
        return (
          <div key={x.cle} className="br">
            <div className="brh"><b>{x.cle}</b><span>{x.couverts} / {x.sites} · {p} %</span></div>
            <div className="brt"><div className={`brf${p < SEUIL_COUVERTURE_BAS ? ' lo' : ''}`} style={{ width: `${p}%` }} /></div>
          </div>
        );
      })}
      {max && lignes.length > max && (
        <button className="lien" onClick={() => setTout(!tout)}>
          {tout ? 'Réduire' : `Voir les ${lignes.length - max} autres`}
        </button>
      )}
    </>
  );
}

const nomAlerte = (a: AlertePilotage) => {
  const lieu = a.zone && a.zone !== '—' ? a.zone : a.point_de_vente;
  return lieu ? `${a.marque} — ${lieu}` : a.marque;
};

function Alertes({ alertes, onFiche }: { alertes: AlertePilotage[]; onFiche: (id: string) => void }) {
  const [type, setType] = useState<AlertePilotage['type']>('sans_passage_30j');
  const [ville, setVille] = useState('Toutes');
  const [n, setN] = useState(PAS_ALERTES);

  const sansPassage = alertes.filter((a) => a.type === 'sans_passage_30j');
  const rdv = alertes.filter((a) => a.type === 'rdv_echu');
  const villes = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of alertes) if (a.type === type) m.set(a.ville, (m.get(a.ville) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [alertes, type]);
  const liste = alertes.filter((a) => a.type === type && (ville === 'Toutes' || a.ville === ville));

  if (!alertes.length) {
    return <div className="vide" style={{ padding: 20 }}>Tout le réseau a été visité dans les 30 derniers jours.</div>;
  }
  return (
    <>
      {sansPassage.length > 0 && (
        <div className="al">
          {pluriel(sansPassage.length, 'point')} de vente sans passage depuis plus de 30 jours, dont{' '}
          {sansPassage.filter((a) => a.financeur === 'Aucun').length} sans financeur installé.
        </div>
      )}
      <div className="chips" style={{ margin: '10px 0' }}>
        <button className={`chip${type === 'sans_passage_30j' ? ' on' : ''}`} onClick={() => { setType('sans_passage_30j'); setVille('Toutes'); setN(PAS_ALERTES); }}>
          Sans passage ({sansPassage.length})
        </button>
        <button className={`chip${type === 'rdv_echu' ? ' on' : ''}`} onClick={() => { setType('rdv_echu'); setVille('Toutes'); setN(PAS_ALERTES); }}>
          Passage annoncé échu ({rdv.length})
        </button>
      </div>
      {villes.length > 1 && (
        <select className="inp" style={{ marginBottom: 10 }} value={ville} onChange={(e) => { setVille(e.target.value); setN(PAS_ALERTES); }} aria-label="Ville">
          <option value="Toutes">Toutes les villes</option>
          {villes.map(([v, c]) => <option key={v} value={v}>{v} ({c})</option>)}
        </select>
      )}
      {!liste.length && <div className="vide" style={{ padding: 20 }}>Aucune alerte de ce type.</div>}
      {liste.slice(0, n).map((a) => {
        const j = joursDepuis(a.derniere_visite);
        return (
          <button key={`${a.type}-${a.showroom_id}`} className="it" onClick={() => onFiche(a.showroom_id)}>
            <span className="pt pt2" />
            <span style={{ minWidth: 0 }}>
              <span className="itt">{nomAlerte(a)}</span>
              <span className="its">{a.groupe} · {a.ville}{a.financeur === 'Aucun' ? ' · sans financeur' : ''}</span>
            </span>
            <span className="itr">
              <span className="its">{a.type === 'rdv_echu' ? 'passage annoncé échu' : 'à relancer'}</span>
              <span className="its">{j === null ? 'jamais visité' : `${j} j`}</span>
            </span>
          </button>
        );
      })}
      {liste.length > n && (
        <button className="lien" onClick={() => setN(n + PAS_ALERTES * 3)}>
          Afficher la suite ({liste.length - n} restant{liste.length - n > 1 ? 's' : ''})
        </button>
      )}
    </>
  );
}

function Export() {
  const mois = useMemo(() => moisExport(), []);
  const [cle, setCle] = useState(mois[0].cle);
  const [etat, setEtat] = useState<{ envoi: boolean; message: string; erreur: boolean }>({ envoi: false, message: '', erreur: false });

  const exporter = async () => {
    const m = mois.find((x) => x.cle === cle)!;
    setEtat({ envoi: true, message: '', erreur: false });
    try {
      const r = await exporterVisites(m.debut, m.fin);
      telecharger(`DAA_animation_reseau_${m.cle}.csv`, r.csv);
      setEtat({ envoi: false, message: `${pluriel(r.lignes, 'visite')} exportée${r.lignes > 1 ? 's' : ''} pour ${m.libelle}.`, erreur: false });
    } catch (e) {
      setEtat({ envoi: false, message: e instanceof Error ? e.message : 'Export impossible.', erreur: true });
    }
  };

  return (
    <>
      <label className="lbl" htmlFor="pl-mois">Mois</label>
      <select className="inp" id="pl-mois" value={cle} onChange={(e) => setCle(e.target.value)} style={{ marginBottom: 10 }}>
        {mois.map((m) => <option key={m.cle} value={m.cle}>{m.libelle}</option>)}
      </select>
      <button className="btn bs" onClick={() => void exporter()} disabled={etat.envoi}>
        {etat.envoi ? 'Préparation…' : 'Exporter les visites en CSV'}
      </button>
      {etat.message && <div className={etat.erreur ? 'al' : 'al g'} style={{ marginTop: 10 }}>{etat.message}</div>}
      <div className="note">
        Export mensuel destiné au comité de direction : une ligne par visite, avec gestes, contacts,
        démonstrations et verbatims. Fichier compatible Excel (séparateur point-virgule).
      </div>
    </>
  );
}

/** Lot 3 — rapports générés le 1er de chaque mois à 06:00 (brief §9). */
function Rapports() {
  const [liste, setListe] = useState<RapportMensuel[] | null | undefined>(undefined);
  const [erreur, setErreur] = useState('');
  useEffect(() => {
    listerRapports().then(setListe).catch((e: unknown) => setErreur(e instanceof Error ? e.message : 'Rapports indisponibles.'));
  }, []);
  const mois = (m: string) => new Date(`${m}T00:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const ouvrir = (m: string) => { setErreur(''); telechargerRapport(m).catch((e: unknown) => setErreur(e instanceof Error ? e.message : 'Téléchargement impossible.')); };
  return (
    <>
      {erreur && <div className="al">{erreur}</div>}
      {liste === null && <div className="note">Disponible une fois l'application reliée au serveur.</div>}
      {liste && liste.length === 0 && <div className="note">Aucun rapport pour l'instant : le premier sera produit le 1er du mois prochain à 6 h.</div>}
      {liste?.map((r) => (
        <button key={r.mois} className="it" onClick={() => ouvrir(r.mois)}>
          <span>
            <span className="itt" style={{ textTransform: 'capitalize' }}>{mois(r.mois)}</span>
            <span className="its">{pluriel(r.lignes, 'visite')} · produit le {dateFR(r.genere_at)}{r.envoye_at ? ' · envoyé' : ''}</span>
          </span>
          <span className="itr lk">CSV</span>
        </button>
      ))}
      <div className="note">Produit automatiquement le 1er de chaque mois à 6 h (heure de Casablanca) : une ligne par visite du mois écoulé, même format que l'export ci-dessus.</div>
    </>
  );
}

export function Pilotage({ onFiche }: { onFiche: (id: string) => void }) {
  const [jours, setJours] = useState<number | null>(() => {
    const v = localStorage.getItem(CLE_PERIODE);
    return v === 'tout' ? null : v ? Number(v) : 30;
  });
  const [p, setP] = useState<P | null>(null);
  const [depuisCache, setDepuisCache] = useState(false);
  const [erreur, setErreur] = useState('');
  const [chargement, setChargement] = useState(true);

  const charger = useCallback(async (j: number | null) => {
    setChargement(true);
    setErreur('');
    try {
      const r = await chargerPilotage(j);
      setP(r.donnees);
      setDepuisCache(r.depuisCache);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Pilotage indisponible.');
    } finally {
      setChargement(false);
    }
  }, []);

  useEffect(() => { void charger(jours); }, [charger, jours]);

  const choisir = (j: number | null) => { localStorage.setItem(CLE_PERIODE, j === null ? 'tout' : String(j)); setJours(j); };

  const couverture = p ? pourcentage(p.reseau.couverts, p.reseau.sites) : 0;

  return (
    <>
      <div className="chips" style={{ marginBottom: 13 }}>
        {PERIODES.map((x) => (
          <button key={x.libelle} className={`chip${jours === x.jours ? ' on' : ''}`} onClick={() => choisir(x.jours)}>{x.libelle}</button>
        ))}
      </div>

      {erreur && <div className="al">{erreur} <button className="lien" onClick={() => void charger(jours)}>Réessayer</button></div>}
      {!p && chargement && <div className="vide">Calcul des indicateurs…</div>}

      {p && (
        <div style={{ opacity: chargement ? 0.55 : 1, transition: 'opacity .15s' }}>
          {depuisCache && (
            <div className="sync"><span><b>Hors connexion</b> — chiffres du {dateFR(p.calcule_at)} à {heureFR(p.calcule_at)}</span></div>
          )}
          <div className="kpis">
            <div className="kpi">
              <div className="kv">{p.visites_conformes}</div>
              <div className="kl">visites conformes au protocole</div>
            </div>
            <div className="kpi">
              <div className={`kv${couverture < SEUIL_COUVERTURE_BAS ? ' w' : ''}`}>{couverture}%</div>
              <div className="kl">de couverture à 30 jours</div>
            </div>
            <div className="kpi">
              <div className="kv">{p.demonstrations}</div>
              <div className="kl">démonstrations du simulateur</div>
            </div>
            <div className="kpi">
              <div className="kv">{p.verbatims}</div>
              <div className="kl">verbatims collectés</div>
            </div>
          </div>
          <div className="note">
            {pluriel(p.visites_totales, 'visite consignée', 'visites consignées')} sur la période
            {p.visites_totales > 0 && ` · ${pourcentage(p.visites_conformes, p.visites_totales)} % conformes`}
            {' · '}{p.reseau.couverts} point{p.reseau.couverts > 1 ? 's' : ''} de vente couvert{p.reseau.couverts > 1 ? 's' : ''} sur {p.reseau.sites} actifs.
          </div>

          <div className="sect">Couverture par ville</div>
          <Barres lignes={p.par_ville} />

          <div className="sect">Couverture par groupe partenaire</div>
          <Barres lignes={p.par_groupe} max={GROUPES_VISIBLES} />

          {p.attentes.length > 0 && (
            <>
              <div className="sect">Attentes les plus citées</div>
              <table className="tbl">
                <thead><tr><th>Attente</th><th style={{ textAlign: 'right' }}>Citations</th></tr></thead>
                <tbody>
                  {p.attentes.map((a) => <tr key={a.attente}><td>{a.attente}</td><td className="n">{a.citations}</td></tr>)}
                </tbody>
              </table>
            </>
          )}

          <div className="sect">Alertes — plus de 30 jours sans passage</div>
          <Alertes alertes={p.alertes} onFiche={onFiche} />

          <div className="sect">Reporting direction</div>
          <Export />
          <div className="sect">Rapports mensuels automatiques</div>
          <Rapports />
          <div className="note" style={{ marginTop: 16 }}>Indicateurs calculés le {dateFR(p.calcule_at)} à {heureFR(p.calcule_at)} (heure de Casablanca).</div>
        </div>
      )}
    </>
  );
}
