// Lot 3 — Les outils (brief §8.5) : simulateur Mourabaha, fiche argumentaire
// téléchargeable, PLV numérique avec QR code. Ils conditionnent les gestes 2
// et 3 du protocole. Tout fonctionne hors connexion.

import { useEffect, useMemo, useState } from 'react';
import { ARGUMENTS, PLV, urlSimulateur } from '../domain/outils';
import {
  DUREES, MENTION_SIMULATEUR, PARAMETRES_DEFAUT, TAUX_DEFAUT, dh, echeancier, simuler, type ParametresSimulation,
} from '../domain/simulateur';
import { cheminSvg, encoderQR } from '../outils/qr';
import { dessinerFiche, dessinerPlv, partager, telechargerPdf, versPdf, versPng } from '../outils/visuels';

type Outil = 'sim' | 'arg' | 'plv';

const LISTE: readonly (readonly [Outil, string, string])[] = [
  ['sim', 'Simulateur Mourabaha Auto', 'Mensualité et échéancier, à dérouler devant le conseiller.'],
  ['arg', 'Fiche argumentaire', 'Une page, les six arguments à laisser au plateau.'],
  ['plv', 'PLV numérique', 'Le visuel à afficher ou à envoyer au showroom.'],
];

/** Adresse publique de production : c'est elle que le QR code imprimé doit porter. */
export const ORIGINE_PUBLIQUE: string = import.meta.env.VITE_URL_PUBLIQUE || 'https://daa-animation-reseau.vercel.app';

export function Outils() {
  const [outil, setOutil] = useState<Outil | null>(null);
  useEffect(() => { window.scrollTo(0, 0); }, [outil]);

  if (outil) {
    return (
      <>
        <button className="bk" onClick={() => setOutil(null)}>← Outils</button>
        {outil === 'sim' && <Simulateur />}
        {outil === 'arg' && <Fiche />}
        {outil === 'plv' && <Plv />}
      </>
    );
  }
  return (
    <>
      <div className="sect">Outils d'animation</div>
      {LISTE.map(([k, t, s]) => (
        <button key={k} className="it" onClick={() => setOutil(k)}>
          <span><span className="itt">{t}</span><span className="its">{s}</span></span>
          <span className="itr" style={{ color: 'var(--gris)' }}>›</span>
        </button>
      ))}
      <div className="note">Les gestes 2 et 3 du protocole reposent sur ces outils. Ce sont les deux demandes les plus fréquentes du réseau.</div>
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// SIMULATEUR
// ─────────────────────────────────────────────────────────────
const CLE_SIM = 'daa-simulateur';

function Montant({ id, libelle, valeur, onChange }: { id: string; libelle: string; valeur: number; onChange: (x: number) => void }) {
  return (
    <>
      <label className="lbl" htmlFor={id} style={{ marginTop: 10 }}>{libelle}</label>
      <input className="inp" id={id} type="number" inputMode="numeric" min={0} step={1000}
        value={Number.isFinite(valeur) ? valeur : ''} onChange={(e) => onChange(e.target.value === '' ? Number.NaN : Number(e.target.value))} />
    </>
  );
}

/**
 * Simulateur Mourabaha (§8.5). En mode public (QR code de la PLV), le taux de
 * marge n'est pas modifiable : seul le taux indicatif est affiché.
 */
export function Simulateur({ publique = false }: { publique?: boolean }) {
  const [p, setP] = useState<ParametresSimulation>(() => {
    if (publique) return PARAMETRES_DEFAUT;
    try { return { ...PARAMETRES_DEFAUT, ...(JSON.parse(localStorage.getItem(CLE_SIM) ?? '{}') as Partial<ParametresSimulation>) }; }
    catch { return PARAMETRES_DEFAUT; }
  });
  const [toutVoir, setToutVoir] = useState(false);
  useEffect(() => { if (!publique) localStorage.setItem(CLE_SIM, JSON.stringify(p)); }, [p, publique]);

  const maj = (k: keyof ParametresSimulation) => (x: number) => setP((v) => ({ ...v, [k]: x }));
  const r = simuler(p);
  const ech = useMemo(() => echeancier(p), [p]);
  const apportTrop = Number.isFinite(p.apport) && Number.isFinite(p.prix) && p.apport > p.prix;

  return (
    <>
      <div className="sect">Simulateur Mourabaha Auto</div>
      <div className="card">
        <Montant id="sim-prix" libelle="Prix du véhicule (DH)" valeur={p.prix} onChange={maj('prix')} />
        <Montant id="sim-apport" libelle="Apport du client (DH)" valeur={p.apport} onChange={maj('apport')} />
        {apportTrop && <div className="note" style={{ color: 'var(--alerte)' }}>L'apport dépasse le prix du véhicule.</div>}
        <span className="lbl" style={{ marginTop: 10 }}>Durée</span>
        <div className="chips">
          {DUREES.map((d) => (
            <button key={d} className={`chip${p.duree === d ? ' on' : ''}`} onClick={() => setP((v) => ({ ...v, duree: d }))}>{d} mois</button>
          ))}
        </div>
        {publique ? (
          <div className="note" style={{ marginTop: 12 }}>Taux de marge indicatif : {String(TAUX_DEFAUT).replace('.', ',')} % par an.</div>
        ) : (
          <>
            <label className="lbl" htmlFor="sim-taux" style={{ marginTop: 12 }}>Taux de marge annuel</label>
            <input className="inp" id="sim-taux" type="number" inputMode="decimal" step={0.1} min={0} disabled={p.easy}
              value={Number.isFinite(p.taux) ? p.taux : ''} onChange={(e) => maj('taux')(e.target.value === '' ? Number.NaN : Number(e.target.value))} />
          </>
        )}
        <div className="chips" style={{ marginTop: 10 }}>
          <button className={`chip${p.easy ? ' on' : ''}`} onClick={() => setP((v) => ({ ...v, easy: !v.easy }))}>
            Mourabaha Easy — sans surcoût
          </button>
        </div>
        {p.easy && <div className="note">Réservée aux marques partenaires.</div>}
      </div>

      <div className="res" aria-live="polite">
        <div className="resl">Mensualité</div>
        <div className="resv">{dh(r.mensualite)} <span style={{ fontSize: 16, fontWeight: 400 }}>DH</span></div>
        <div className="resd">
          Montant financé {dh(r.capital)} DH sur {p.duree} mois<br />
          Marge totale {dh(r.marge)} DH · Coût total {dh(r.cout_total)} DH
        </div>
      </div>

      <div className="sect">Échéancier</div>
      <div className="card ech">
        {(ech.length <= 5 ? ech : [...ech.slice(0, 3), null, ech[ech.length - 1]]).map((e) => e ? (
          <div key={e.rang}><span>Échéance {e.rang}</span><b>{dh(e.mensualite)} DH</b></div>
        ) : (
          <div key="suite"><span>…</span><span style={{ color: 'var(--gris)' }}>{ech.length - 4} échéances</span></div>
        ))}
      </div>
      {ech.length > 0 && (
        <button className="lk" style={{ marginBottom: 9 }} onClick={() => setToutVoir((x) => !x)}>
          {toutVoir ? 'Masquer le détail' : `Détail des ${ech.length} échéances`}
        </button>
      )}
      {toutVoir && (
        <table className="tbl" style={{ marginBottom: 9 }}>
          <thead><tr><th>N°</th><th>Capital</th><th>Marge</th><th>Restant dû</th></tr></thead>
          <tbody>
            {ech.map((e) => (
              <tr key={e.rang}><td>{e.rang}</td><td className="n">{dh(e.capital)}</td><td className="n">{dh(e.marge)}</td><td className="n">{dh(e.restant)}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="note">{MENTION_SIMULATEUR}</div>
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// FICHE ARGUMENTAIRE
// ─────────────────────────────────────────────────────────────
function useAction() {
  const [etat, setEtat] = useState<{ cours: boolean; message: string; erreur: boolean }>({ cours: false, message: '', erreur: false });
  const lancer = async (f: () => Promise<string>) => {
    setEtat({ cours: true, message: '', erreur: false });
    try { setEtat({ cours: false, message: await f(), erreur: false }); }
    catch (e) { setEtat({ cours: false, message: e instanceof Error ? e.message : 'Action impossible.', erreur: true }); }
  };
  return [etat, lancer] as const;
}

function Fiche() {
  const [etat, lancer] = useAction();
  return (
    <>
      <div className="sect">Fiche argumentaire</div>
      {ARGUMENTS.map(([t, x]) => (
        <div key={t} className="card"><div className="ct" style={{ fontSize: 14.5 }}>{t}</div><div className="cm">{x}</div></div>
      ))}
      <button className="btn bp" disabled={etat.cours} onClick={() => void lancer(async () => {
        await telechargerPdf(await dessinerFiche(), 'DAA_fiche_argumentaire.pdf', 'A4', 'Fiche argumentaire Mourabaha Auto');
        return 'Fiche téléchargée (PDF, format A4).';
      })}>{etat.cours ? 'Préparation…' : 'Télécharger la fiche'}</button>
      <button className="btn bs" style={{ marginTop: 8 }} disabled={etat.cours} onClick={() => void lancer(async () => {
        const pdf = await versPdf(await dessinerFiche(), 'A4', 'Fiche argumentaire Mourabaha Auto');
        const ok = await partager(pdf, 'DAA_fiche_argumentaire.pdf', 'DAR AL AMANE — Mourabaha Auto', 'Fiche argumentaire Mourabaha Auto');
        return ok ? '' : 'Partage indisponible sur cet appareil : la fiche a été téléchargée.';
      })}>Envoyer au conseiller</button>
      {etat.message && <div className={etat.erreur ? 'al' : 'al g'} style={{ marginTop: 10 }}>{etat.message}</div>}
      <div className="note">À laisser au conseiller lors du geste 2. Une page, six arguments, aucun tarif.</div>
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// PLV NUMÉRIQUE
// ─────────────────────────────────────────────────────────────
function Qr({ texte, taille }: { texte: string; taille: number }) {
  const { d, taille: n } = useMemo(() => cheminSvg(encoderQR(texte)), [texte]);
  return (
    <svg className="plvqr" width={taille} height={taille} viewBox={`0 0 ${n} ${n}`} role="img" aria-label={`QR code : ${texte}`}
      shapeRendering="crispEdges">
      <rect width={n} height={n} fill="#fff" />
      <path d={d} fill="#262A2D" />
    </svg>
  );
}

function Plv() {
  const url = urlSimulateur(ORIGINE_PUBLIQUE);
  const [etat, lancer] = useAction();
  return (
    <>
      <div className="sect">PLV numérique</div>
      <div className="plv">
        <div style={{ fontSize: 11, letterSpacing: 0.4, color: 'rgba(255,255,255,.7)' }}>{PLV.entite}</div>
        <div className="plvm" style={{ marginTop: 11 }}>{PLV.accroche[0]}<br />{PLV.accroche[1]}</div>
        <div className="plvs">{PLV.sous_titre[0]}<br />{PLV.sous_titre[1]}</div>
        <Qr texte={url} taille={132} />
        <div className="plvs" style={{ fontWeight: 700, color: '#fff' }}>{PLV.qr}</div>
      </div>
      <div className="note">Le QR code ouvre le simulateur public : <span style={{ wordBreak: 'break-all' }}>{url}</span></div>
      <div className="note">Format destiné au comptoir et au bureau du conseiller. Le geste 2 consiste à en déposer un exemplaire et à consigner le dépôt, ce qui alimente le suivi de la part d'affichage.</div>
      <button className="btn bp" style={{ marginTop: 12 }} disabled={etat.cours} onClick={() => void lancer(async () => {
        await telechargerPdf(await dessinerPlv(url), 'DAA_PLV_Mourabaha_Auto.pdf', 'A5', 'PLV Mourabaha Auto');
        return 'PLV téléchargée (PDF, format A5, prête à imprimer).';
      })}>{etat.cours ? 'Préparation…' : 'Télécharger pour impression'}</button>
      <div className="sect">Envoyer au showroom</div>
      <button className="btn bs" disabled={etat.cours} onClick={() => void lancer(async () => {
        const png = await versPng(await dessinerPlv(url));
        const ok = await partager(png, 'DAA_PLV_Mourabaha_Auto.png', 'DAR AL AMANE — Mourabaha Auto',
          'Mourabaha Auto — accord sous 24 heures. Simulez votre mensualité : ' + url);
        return ok ? '' : 'Partage indisponible sur cet appareil : le visuel a été téléchargé.';
      })}>Partager le visuel</button>
      {etat.message && <div className={etat.erreur ? 'al' : 'al g'} style={{ marginTop: 10 }}>{etat.message}</div>}
      <div className="note">Le partage utilise l'application de messagerie du téléphone.</div>
    </>
  );
}
