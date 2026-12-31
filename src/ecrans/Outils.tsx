// Lot 3 — Les outils (brief §8.5) : simulateur Mourabaha, fiche argumentaire
// téléchargeable, PLV numérique avec QR code. Ils conditionnent les gestes 2
// et 3 du protocole. Tout fonctionne hors connexion.

import { useEffect, useMemo, useState } from 'react';
import { ARGUMENTS, PLV, urlSimulateur } from '../domain/outils';
import {
  LISTE_SEGMENTS, MENTION_SIMULATEUR, MESSAGE_EASY, PARAMETRES_DEFAUT, dh, dh2, dureeMax, dureeValide, dureesEligibles,
  estSegment, grille, montantMourabaha, type CodeSegment, type ParametresSimulation,
} from '../domain/simulateur';
import { cheminSvg, encoderQR } from '../outils/qr';
import { Icone, type NomIcone } from './icones';
import { dessinerFiche, dessinerPlv, telechargerPdf, versPdf, versPng } from '../outils/visuels';
import { lireParametresSimulation, partageApplication, partageFiche, partagePlv, partageSimulation } from '../domain/partage';
import { BoutonPartager } from './Partage';

type Outil = 'sim' | 'arg' | 'plv';

const LISTE: readonly (readonly [Outil, string, string, NomIcone])[] = [
  ['sim', 'Simulateur Mourabaha Auto', 'Mensualité par type de client, à dérouler devant le conseiller.', 'calcul'],
  ['arg', 'Fiche argumentaire', 'Une page, les six arguments à laisser au plateau.', 'document'],
  ['plv', 'PLV numérique', 'Le visuel à afficher ou à envoyer au showroom.', 'qr'],
];

/** Adresse publique de production : c'est elle que le QR code imprimé doit porter. */
export const ORIGINE_PUBLIQUE: string = import.meta.env.VITE_URL_PUBLIQUE || 'https://daa-animation-reseau.vercel.app';

export function Outils() {
  const [outil, setOutil] = useState<Outil | null>(null);
  useEffect(() => { window.scrollTo(0, 0); }, [outil]);

  if (outil) {
    return (
      <>
        <button className="bk" onClick={() => setOutil(null)}><Icone nom="retour" taille={20} />Outils</button>
        {outil === 'sim' && <Simulateur />}
        {outil === 'arg' && <Fiche />}
        {outil === 'plv' && <Plv />}
      </>
    );
  }
  return (
    <>
      <div className="sect">Outils d'animation</div>
      {LISTE.map(([k, t, s, i]) => (
        <button key={k} className="it" style={{ minHeight: 84 }} onClick={() => setOutil(k)}>
          <span className="iti"><Icone nom={i} /></span>
          <span className="itc"><span className="itt">{t}</span><span className="its">{s}</span></span>
          <span className="itr"><Icone nom="chevron" /></span>
        </button>
      ))}
      <div className="note">Les gestes 2 et 3 du protocole reposent sur ces outils. Ce sont les deux demandes les plus fréquentes du réseau.</div>
      <div className="sect">Partager l'application</div>
      <BoutonPartager libelle="Envoyer le lien de l'application" partage={partageApplication(ORIGINE_PUBLIQUE)} />
      <div className="note">Pour un collègue commercial ou chargé de clientèle : le lien d'accès, sans aucun identifiant. Chacun se connecte avec son agence et son matricule.</div>
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// SIMULATEUR
// ─────────────────────────────────────────────────────────────
const CLE_SIM = 'daa-simulateur-segmente';

function Montant({ id, libelle, valeur, onChange }: { id: string; libelle: string; valeur: number; onChange: (x: number) => void }) {
  return (
    <>
      <label className="lbl" htmlFor={id} style={{ marginTop: 14 }}>{libelle}</label>
      <input className="inp" id={id} type="number" inputMode="numeric" min={0} step={1000}
        value={Number.isFinite(valeur) ? valeur : ''} onChange={(e) => onChange(e.target.value === '' ? Number.NaN : Number(e.target.value))} />
    </>
  );
}

function parametresEnregistres(): ParametresSimulation {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_SIM) ?? '{}') as Partial<ParametresSimulation>;
    const segment = estSegment(v.segment) ? v.segment : PARAMETRES_DEFAUT.segment;
    const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
    return {
      offre: v.offre === 'easy' ? 'easy' : 'basique',
      segment,
      prix: num(v.prix, PARAMETRES_DEFAUT.prix),
      avance: num(v.avance, PARAMETRES_DEFAUT.avance),
      duree: dureeValide(segment, num(v.duree, PARAMETRES_DEFAUT.duree)),
    };
  } catch { return PARAMETRES_DEFAUT; }
}

/**
 * Simulateur Mourabaha Auto segmenté (classeur « SIMULATEUR AUTO BON »).
 * Le taux n'apparaît jamais : ni à l'écran, ni dans le lien partagé.
 * Mourabaha Easy : pas de calcul, renvoi vers le concessionnaire.
 */
export function Simulateur({ publique = false }: { publique?: boolean }) {
  const [p, setP] = useState<ParametresSimulation>(() => (publique ? lireParametresSimulation(window.location.search) : parametresEnregistres()));
  const [detail, setDetail] = useState(false);
  useEffect(() => { if (!publique) localStorage.setItem(CLE_SIM, JSON.stringify(p)); }, [p, publique]);

  const maj = (k: 'prix' | 'avance') => (x: number) => setP((v) => ({ ...v, [k]: x }));
  const choisirSegment = (segment: CodeSegment) => setP((v) => ({ ...v, segment, duree: dureeValide(segment, v.duree) }));
  const g = useMemo(() => grille(p), [p]);
  const r = g.find((l) => l.duree === p.duree);
  const avanceTrop = Number.isFinite(p.avance) && Number.isFinite(p.prix) && p.avance > p.prix;
  const montant = montantMourabaha(p);
  const origine = ORIGINE_PUBLIQUE; // jamais une adresse de déploiement Vercel, fermée au public

  return (
    <>
      <div className="sect">Simulateur Mourabaha Auto</div>
      <div className="seg" role="tablist" aria-label="Offre">
        {([['basique', 'Mourabaha Basique'], ['easy', 'Mourabaha Easy']] as const).map(([k, t]) => (
          <button key={k} role="tab" aria-selected={p.offre === k} className={`chip${p.offre === k ? ' on' : ''}`}
            onClick={() => setP((v) => ({ ...v, offre: k }))}>{t}</button>
        ))}
      </div>

      {p.offre === 'easy' ? (
        <>
          <div className="res" aria-live="polite">
            <div className="resl">Mourabaha Easy</div>
            <div className="resv" style={{ fontSize: 22, lineHeight: 1.3 }}>{MESSAGE_EASY}</div>
            <div className="resd">Les conditions de la Mourabaha Easy sont propres à chaque marque partenaire.</div>
          </div>
          <div style={{ marginTop: 14 }}>
            <BoutonPartager libelle={publique ? 'Partager' : 'Envoyer au client'} partage={partageSimulation(origine, p)} />
          </div>
        </>
      ) : (
        <>
          <div className="card">
            <label className="lbl" htmlFor="sim-client">Type de client</label>
            <select className="inp" id="sim-client" value={p.segment} onChange={(e) => choisirSegment(e.target.value as CodeSegment)}>
              {LISTE_SEGMENTS.map((s) => <option key={s.code} value={s.code}>{s.libelle}</option>)}
            </select>
            <Montant id="sim-prix" libelle="Prix d’acquisition (DH)" valeur={p.prix} onChange={maj('prix')} />
            <Montant id="sim-avance" libelle="Avance (DH)" valeur={p.avance} onChange={maj('avance')} />
            {avanceTrop && <div className="note" style={{ color: 'var(--alerte)' }}>L’avance dépasse le prix d’acquisition.</div>}
            <div className="note">Montant de la Mourabaha : <b>{dh(montant)} DH</b></div>
            <span className="lbl" style={{ marginTop: 14 }}>Durée</span>
            <div className="chips">
              {dureesEligibles(p.segment).map((d) => (
                <button key={d} className={`chip${p.duree === d ? ' on' : ''}`} onClick={() => setP((v) => ({ ...v, duree: d }))}>{d} mois</button>
              ))}
            </div>
            <div className="note">Durée maximale pour ce profil : {dureeMax(p.segment)} mois.</div>
          </div>

          <div className="res" aria-live="polite">
            <div className="resl">Mensualité totale, Takaful compris</div>
            <div className="resv">{dh2(r?.mensualiteTotale ?? 0)} <span style={{ fontSize: 17, fontWeight: 600 }}>DH / mois</span></div>
            <div className="resd">
              Mensualité {dh2(r?.mensualite ?? 0)} DH + Takaful {dh2(r?.takaful ?? 0)} DH, sur {p.duree} mois<br />
              Prix de revente {dh(r?.prixRevente ?? 0)} DH · Marge DAA {dh(r?.marge ?? 0)} DH
            </div>
          </div>

          <div className="sect">Grille de simulation</div>
          <table className="tbl" style={{ marginBottom: 9 }}>
            <thead><tr><th>Durée</th><th style={{ textAlign: 'right' }}>Mensualité totale</th><th style={{ textAlign: 'right' }}>Prix de revente</th></tr></thead>
            <tbody>
              {g.map((l) => (
                <tr key={l.duree} onClick={l.eligible ? () => setP((v) => ({ ...v, duree: l.duree })) : undefined}
                  style={{ cursor: l.eligible ? 'pointer' : undefined, background: l.duree === p.duree ? 'var(--vertP)' : undefined, color: l.eligible ? undefined : 'var(--gris)' }}>
                  <td>{l.duree} mois</td>
                  {l.eligible ? (
                    <><td className="n">{dh2(l.mensualiteTotale!)}</td><td className="n">{dh(l.prixRevente!)}</td></>
                  ) : (
                    <td colSpan={2} style={{ textAlign: 'right' }}>Non éligible</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          <button className="lk" style={{ marginBottom: 8 }} onClick={() => setDetail((x) => !x)}>
            {detail ? 'Masquer le détail' : 'Détail : mensualité, Takaful et marge'}
          </button>
          {detail && (
            <table className="tbl" style={{ marginBottom: 9 }}>
              <thead><tr><th>Durée</th><th style={{ textAlign: 'right' }}>Mensualité</th><th style={{ textAlign: 'right' }}>Takaful</th><th style={{ textAlign: 'right' }}>Marge DAA</th></tr></thead>
              <tbody>
                {g.filter((l) => l.eligible).map((l) => (
                  <tr key={l.duree}><td>{l.duree}</td><td className="n">{dh2(l.mensualite!)}</td><td className="n">{dh2(l.takaful!)}</td><td className="n">{dh(l.marge!)}</td></tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="note">Les durées au-delà du plafond du type de client ne sont pas simulées. {MENTION_SIMULATEUR}</div>
          <div style={{ marginTop: 14 }}>
            <BoutonPartager libelle={publique ? 'Partager ma simulation' : 'Envoyer la simulation au client'}
              partage={partageSimulation(origine, p)} disabled={!(montant > 0)} />
          </div>
        </>
      )}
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
        <div key={t} className="card" style={{ display: 'flex', gap: 12 }}>
          <span className="iti" style={{ width: 34, height: 34, borderRadius: 10, fontWeight: 700, fontSize: 14 }}>{ARGUMENTS.findIndex((a) => a[0] === t) + 1}</span>
          <div><div className="ct" style={{ fontSize: 15 }}>{t}</div><div className="cm">{x}</div></div>
        </div>
      ))}
      <div className="pile" style={{ marginTop: 16 }}>
      <button className="btn bp" disabled={etat.cours} onClick={() => void lancer(async () => {
        await telechargerPdf(await dessinerFiche(), 'DAA_fiche_argumentaire.pdf', 'A4', 'Fiche argumentaire Mourabaha Auto');
        return 'Fiche téléchargée (PDF, format A4).';
      })}><Icone nom="telecharger" taille={20} />{etat.cours ? 'Préparation…' : 'Télécharger la fiche'}</button>
      <BoutonPartager libelle="Envoyer au conseiller" disabled={etat.cours} partage={partageFiche(ORIGINE_PUBLIQUE)}
        fichier={{ nom: 'DAA_fiche_argumentaire.pdf', libelle: 'le PDF', preparer: async () => versPdf(await dessinerFiche(), 'A4', 'Fiche argumentaire Mourabaha Auto') }} />
      </div>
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
        <div className="plv-h">
          <img src="/logo.png" alt="DAR AL AMANE" />
          <div className="plv-e">{PLV.entite}</div>
        </div>
        <div className="plv-c">
          <div className="plvm">{PLV.accroche[0]}<br /><em>{PLV.accroche[1]}</em></div>
          <div className="plvs">{PLV.sous_titre[0]}<br />{PLV.sous_titre[1]}</div>
          <Qr texte={url} taille={140} />
          <div className="plv-q"><Icone nom="qr" taille={18} />{PLV.qr}</div>
        </div>
      </div>
      <div className="note">Le QR code ouvre le simulateur public : <span style={{ wordBreak: 'break-all' }}>{url}</span></div>
      <div className="note">Format destiné au comptoir et au bureau du conseiller. Le geste 2 consiste à en déposer un exemplaire et à consigner le dépôt, ce qui alimente le suivi de la part d'affichage.</div>
      <button className="btn bp" style={{ marginTop: 14 }} disabled={etat.cours} onClick={() => void lancer(async () => {
        await telechargerPdf(await dessinerPlv(url), 'DAA_PLV_Mourabaha_Auto.pdf', 'A5', 'PLV Mourabaha Auto');
        return 'PLV téléchargée (PDF, format A5, prête à imprimer).';
      })}><Icone nom="telecharger" taille={20} />{etat.cours ? 'Préparation…' : 'Télécharger pour impression'}</button>
      <div className="sect">Envoyer au showroom</div>
      <BoutonPartager libelle="Partager le visuel" disabled={etat.cours} partage={partagePlv(ORIGINE_PUBLIQUE)}
        fichier={{ nom: 'DAA_PLV_Mourabaha_Auto.png', libelle: 'le visuel', preparer: async () => versPng(await dessinerPlv(url)) }} />
      {etat.message && <div className={etat.erreur ? 'al' : 'al g'} style={{ marginTop: 10 }}>{etat.message}</div>}
      <div className="note">WhatsApp, e-mail, SMS ou copie du message. Le visuel est joint quand le téléphone le permet.</div>
    </>
  );
}
