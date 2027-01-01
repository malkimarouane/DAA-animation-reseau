// « Simulateur DAR AL AMANE » : un seul écran, pensé pour le vendeur face à son client.
// Mourabaha Basique uniquement. Le taux n'est jamais affiché ni transmis.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  LISTE_SEGMENTS, PARAMETRES_DEFAUT, dh, dureeValide, dureesEligibles, estSegment, ligne, montantMourabaha,
  type CodeSegment, type ParametresSimulation,
} from '../src/domain/simulateur';
import {
  AFFICHER_MARGE, MENTION, PRIX_MAXIMUM, estLienDeSimulation, lireLien, origineDiffusee, partageAppliVendeur, simulationValide, urlSimu,
} from '../src/domain/simulateur-vendeur';
import { BoutonPartager } from '../src/ecrans/Partage';
import { Icone } from '../src/ecrans/icones';
import { cheminSvg, encoderQR } from '../src/outils/qr';
import { DELAI_LECTURE_MS, afficherTelephone } from '../src/domain/vendeurs';
import { telechargerBlob } from '../src/outils/visuels';
import { appareil, installer, navigateurIntegre, ouverteDepuisAccueil, useInstallation, type Appareil } from './installation';
import { Identification } from './Identification';
import { creerTermSheet } from './termsheet';
import { useVendeur, type Identite } from './vendeur';

const CLE = 'daa-simu';
const ORIGINE = origineDiffusee(window.location.origin);
/** Le client qui ouvre le lien reçu voit sa simulation, pas l'invitation à installer. */
const recuParLien = estLienDeSimulation(window.location.search);

function parametresInitiaux(): ParametresSimulation {
  if (recuParLien) return lireLien(window.location.search);
  try {
    const v = JSON.parse(localStorage.getItem(CLE) ?? '{}') as Partial<ParametresSimulation>;
    const segment = estSegment(v.segment) ? v.segment : PARAMETRES_DEFAUT.segment;
    const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.min(x, PRIX_MAXIMUM) : d);
    return {
      offre: 'basique', segment,
      prix: num(v.prix, PARAMETRES_DEFAUT.prix), avance: num(v.avance, PARAMETRES_DEFAUT.avance),
      duree: dureeValide(segment, num(v.duree, PARAMETRES_DEFAUT.duree)),
    };
  } catch { return PARAMETRES_DEFAUT; }
}

/** Champ en dirhams : milliers séparés pendant la saisie, tout sélectionné au toucher. */
function Montant({ id, libelle, valeur, onChange }: { id: string; libelle: string; valeur: number; onChange: (x: number) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const chiffresApres = useRef<number | null>(null);
  const texte = valeur > 0 ? dh(valeur) : '';
  // les espaces ajoutées ne doivent pas déplacer le curseur
  useLayoutEffect(() => {
    const n = chiffresApres.current;
    if (n === null || !ref.current) return;
    chiffresApres.current = null;
    let i = texte.length;
    for (let reste = n; i > 0 && reste > 0; i--) if (/\d/.test(texte[i - 1])) reste--;
    ref.current.setSelectionRange(i, i);
  });
  return (
    <div className="su-ch">
      <label className="lbl" htmlFor={id}>{libelle}</label>
      <div className="su-mt">
        <input ref={ref} className="inp" id={id} type="text" inputMode="numeric" autoComplete="off" placeholder="0" value={texte}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            const t = e.target.value;
            chiffresApres.current = t.slice(e.target.selectionStart ?? t.length).replace(/\D/g, '').length;
            onChange(Math.min(Number(t.replace(/\D/g, '')) || 0, PRIX_MAXIMUM));
          }} />
        <span>DH</span>
      </div>
    </div>
  );
}

export function Simu() {
  const vendeur = useVendeur();
  const { identite, etape, compter } = vendeur;
  const [p, modifier] = useState(parametresInitiaux);
  // seul un geste du vendeur compte : rouvrir l'application sur l'ancienne simulation n'en est pas une
  const [touche, setTouche] = useState(false);
  const setP = (f: (v: ParametresSimulation) => ParametresSimulation) => { setTouche(true); modifier(f); };
  const [guide, setGuide] = useState(false);
  const [qr, setQr] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const { installee } = useInstallation();
  useEffect(() => { localStorage.setItem(CLE, JSON.stringify(p)); }, [p]);

  const choisir = (segment: CodeSegment) => setP((v) => ({ ...v, segment, duree: dureeValide(segment, v.duree) }));
  const lignes = useMemo(() => dureesEligibles(p.segment).map((d) => ligne(p, d)), [p]);
  const r = lignes.find((l) => l.duree === p.duree);
  const valide = simulationValide(p);
  useEffect(() => {
    if (!touche || !valide) return;
    const t = setTimeout(() => compter(p), DELAI_LECTURE_MS);
    return () => clearTimeout(t);
  }, [p, touche, valide, compter]);
  // un seul geste : le PDF est créé puis la feuille de partage du téléphone s'ouvre (WhatsApp, e-mail…)
  const envoyer = async () => {
    setEnCours(true);
    try {
      const { pdf } = await creerTermSheet(p, new Date(), identite);
      if (navigator.canShare?.({ files: [pdf] })) { await navigator.share({ files: [pdf] }); compter(p, true); }
      else setEnvoi(true);
    } catch (e) {
      // partage refusé (téléphone trop lent, navigateur limité) : l'aperçu permet de partager ou de télécharger
      if (!(e instanceof DOMException && e.name === 'AbortError')) setEnvoi(true);
    } finally { setEnCours(false); }
  };
  const demanderInstallation = async () => { if (!(await installer())) setGuide(true); };

  return (
    <>
      <header className="hd">
        <img className="hd-logo" src="/simu/logo.png" alt="DAR AL AMANE" />
        <div className="hd-c">
          <div className="hd-t">Simulateur Mourabaha Auto</div>
          <div className="hd-s">{identite?.nom ?? 'DAR AL AMANE · Saham Bank'}</div>
        </div>
        {!recuParLien && etape.nom === 'libre' && (
          <button className="hd-out" aria-label="Donner l’application à un collègue" onClick={() => setQr(true)}><Icone nom="qr" /></button>
        )}
      </header>

      {etape.nom === 'chargement' && <main className="bd su"><div className="vide">Ouverture du simulateur…</div></main>}
      {etape.nom === 'formulaire' && (
        <Identification showrooms={etape.showrooms} invitation={etape.invitation} onValider={vendeur.inscrire} onPasVendeur={vendeur.pasVendeur} />
      )}
      {etape.nom === 'libre' && <main className="bd su">
        {!ouverteDepuisAccueil && !recuParLien && (installee ? (
          <div className="al g" role="status"><Icone nom="coche" taille={20} />Application installée. Ouvrez-la depuis l’écran d’accueil de votre téléphone.</div>
        ) : (
          <div className="su-inst">
            <div><b>Gardez-le sur votre téléphone</b><span>Sans mot de passe, utilisable sans réseau.</span></div>
            <button className="btn bs sm" onClick={() => void demanderInstallation()}><Icone nom="telecharger" taille={18} />Installer</button>
          </div>
        ))}

        <section className="card">
          <div className="lbl" id="su-client">Votre client</div>
          <div className="su-seg" role="group" aria-labelledby="su-client">
            {LISTE_SEGMENTS.map((s) => (
              <button key={s.code} className={`chip${p.segment === s.code ? ' on' : ''}`} aria-pressed={p.segment === s.code} onClick={() => choisir(s.code)}>{s.libelle}</button>
            ))}
          </div>
          <div className="su-2">
            <Montant id="su-prix" libelle="Prix du véhicule" valeur={p.prix} onChange={(prix) => setP((v) => ({ ...v, prix }))} />
            <Montant id="su-avance" libelle="Avance" valeur={p.avance} onChange={(avance) => setP((v) => ({ ...v, avance }))} />
          </div>
          <div className="su-fin" aria-live="polite">
            <div><b>Montant à financer</b><span>Prix du véhicule moins avance</span></div>
            <strong>{valide ? dh(montantMourabaha(p)) : '–'} <small>DH</small></strong>
          </div>
          {!valide && (
            <div className="su-err" role="alert">{p.prix > 0 ? 'L’avance doit être inférieure au prix du véhicule.' : 'Saisissez le prix du véhicule.'}</div>
          )}
          <div className="lbl su-dl" id="su-duree">Durée et mensualité hors Takaful</div>
          <div className="su-dur" role="group" aria-labelledby="su-duree">
            {lignes.map((l) => (
              <button key={l.duree} className={p.duree === l.duree ? 'on' : ''} aria-pressed={p.duree === l.duree} onClick={() => setP((v) => ({ ...v, duree: l.duree }))}>
                <b>{l.duree} mois</b><span>{valide ? `${dh(l.mensualite!)} DH` : '–'}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="res" aria-live="polite">
          <div className="resl">Mensualité hors Takaful</div>
          <div className="resv su-v">{valide ? dh(r?.mensualite ?? 0) : '–'} <small>DH / mois</small></div>
          <div className="resd">
            Pendant {p.duree} mois{valide && <> · Takaful à inclure : {dh(r?.takaful ?? 0)} DH / mois</>}
            {AFFICHER_MARGE && valide && <><br />Prix de revente {dh(r?.prixRevente ?? 0)} DH · Marge DAA {dh(r?.marge ?? 0)} DH</>}
          </div>
        </section>

        {recuParLien ? (
          <div className="note">Pour votre offre, adressez-vous à votre conseiller en showroom ou à une agence DAR AL AMANE.</div>
        ) : (
          <div className="pile">
            <button className="btn bp" disabled={!valide || enCours} onClick={() => void envoyer()}>
              <Icone nom="whatsapp" />{enCours ? 'Préparation du PDF…' : 'Envoyer le PDF au client'}
            </button>
            <button className="btn bs" disabled={!valide || enCours} onClick={() => setEnvoi(true)}><Icone nom="document" taille={20} />Voir le PDF</button>
          </div>
        )}
        <p className="note">{MENTION}</p>
        {identite && <p className="note">{identite.nom} · {identite.lieu} · {afficherTelephone(identite.telephone)}. <button className="lien" onClick={() => void vendeur.changer()}>Ce n’est pas vous ?</button></p>}
        {!identite && vendeur.horsVendeur && !recuParLien && <p className="note">Vous êtes vendeur en showroom ? <button className="lien" onClick={vendeur.sIdentifier}>Identifiez-vous</button></p>}
      </main>}

      {guide && <Guide onFermer={() => setGuide(false)} />}
      {envoi && <EnvoiTermSheet p={p} identite={identite} onEnvoye={() => compter(p, true)} onFermer={() => setEnvoi(false)} />}
      {qr && <DonnerApplication onFermer={() => setQr(false)} />}
    </>
  );
}

function Feuille({ titre, onFermer, children }: { titre: string; onFermer: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') onFermer(); };
    document.addEventListener('keydown', f);
    return () => document.removeEventListener('keydown', f);
  }, [onFermer]);
  return (
    <div className="dlg" role="dialog" aria-modal="true" aria-label={titre} onClick={onFermer}>
      <div className="dlg-c su-f" onClick={(e) => e.stopPropagation()}>
        <div className="dlg-t">{titre}</div>
        {children}
        <button className="btn bs" onClick={onFermer}>Fermer</button>
      </div>
    </div>
  );
}

const ETAPES: Record<'iphone' | 'android', readonly React.ReactNode[]> = {
  iphone: [
    <>Dans <b>Safari</b>, touchez <b>Partager</b> (le carré avec une flèche vers le haut). S’il n’est pas visible, touchez d’abord <b>•••</b>.</>,
    <>Faites défiler et touchez <b>Sur l’écran d’accueil</b>.</>,
    <>Touchez <b>Ajouter</b>, puis ouvrez l’application une première fois avec Internet.</>,
  ],
  android: [
    <>Dans <b>Chrome</b>, touchez les <b>trois points</b> en haut à droite.</>,
    <>Touchez <b>Ajouter à l’écran d’accueil</b>, ou <b>Installer l’application</b>.</>,
    <>Touchez <b>Installer</b>, puis ouvrez l’application une première fois avec Internet.</>,
  ],
};

function Guide({ onFermer }: { onFermer: () => void }) {
  const [tel, setTel] = useState<Exclude<Appareil, 'autre'>>(appareil === 'iphone' ? 'iphone' : 'android');
  return (
    <Feuille titre="Installer le simulateur" onFermer={onFermer}>
      {navigateurIntegre && (
        <div className="al">Cette page est ouverte dans une autre application. Ouvrez-la d’abord dans {appareil === 'iphone' ? 'Safari' : 'Chrome'}, depuis le menu, ou scannez le QR code avec l’appareil photo.</div>
      )}
      <div className="seg">
        {([['android', 'Android'], ['iphone', 'iPhone']] as const).map(([k, t]) => (
          <button key={k} className={`chip${tel === k ? ' on' : ''}`} aria-pressed={tel === k} onClick={() => setTel(k)}>{t}</button>
        ))}
      </div>
      <ol className="su-et">{ETAPES[tel].map((e, i) => <li key={i}><span className="etape">{i + 1}</span><div>{e}</div></li>)}</ol>
    </Feuille>
  );
}

function DonnerApplication({ onFermer }: { onFermer: () => void }) {
  const url = urlSimu(ORIGINE);
  const { d, taille } = useMemo(() => cheminSvg(encoderQR(url)), [url]);
  return (
    <Feuille titre="Donner l’application à un collègue" onFermer={onFermer}>
      <div className="dlg-m su-m">À scanner avec l’appareil photo du téléphone. Touchez ensuite « Installer ».</div>
      <svg className="plvqr" width={220} height={220} viewBox={`0 0 ${taille} ${taille}`} role="img" aria-label={`QR code : ${url}`} shapeRendering="crispEdges">
        <rect width={taille} height={taille} fill="#fff" /><path d={d} fill="#262A2D" />
      </svg>
      <div className="su-url">{url.replace(/^https?:\/\//, '')}</div>
      <div className="su-p"><BoutonPartager libelle="Envoyer le lien" partage={partageAppliVendeur(ORIGINE)} /></div>
    </Feuille>
  );
}

/** Aperçu du term sheet, puis partage du PDF par la feuille de partage du téléphone. */
function EnvoiTermSheet({ p, identite, onEnvoye, onFermer }: { p: ParametresSimulation; identite: Identite | null; onEnvoye: () => void; onFermer: () => void }) {
  const [doc, setDoc] = useState<{ pdf: File; apercu: string } | null>(null);
  const [info, setInfo] = useState('');
  // Préparé dès l'ouverture : sur iPhone, le partage doit suivre immédiatement le toucher.
  useEffect(() => {
    let actif = true;
    creerTermSheet(p, new Date(), identite)
      .then((d) => { if (actif) setDoc(d); })
      .catch(() => { if (actif) setInfo('Le document n’a pas pu être préparé. Fermez puis réessayez.'); });
    return () => { actif = false; };
  }, [p, identite]);

  const partageable = !!doc && !!navigator.canShare?.({ files: [doc.pdf] });
  const telecharger = () => { if (doc) { telechargerBlob(doc.pdf.name, doc.pdf); onEnvoye(); setInfo('PDF téléchargé. Joignez-le à votre message au client.'); } };
  const partager = async () => {
    if (!doc) return;
    try {
      // le fichier seul : avec un texte, certaines messageries n'envoient que le texte
      await navigator.share({ files: [doc.pdf] });
      onEnvoye();
      onFermer();
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setInfo('Partage impossible sur ce téléphone : téléchargez le PDF.');
    }
  };

  return (
    <Feuille titre="Term sheet pour votre client" onFermer={onFermer}>
      <div className="su-ap">{doc ? <img src={doc.apercu} alt="Aperçu du term sheet" /> : <span>{info ? '' : 'Préparation du PDF…'}</span>}</div>
      {info && <div className="al g" role="status">{info}</div>}
      <div className="pile su-p">
        {(partageable || !doc) && (
          <button className="btn bp" disabled={!doc} onClick={() => void partager()}><Icone nom="whatsapp" />WhatsApp, e-mail…</button>
        )}
        <button className={`btn ${doc && !partageable ? 'bp' : 'bs'}`} disabled={!doc} onClick={telecharger}><Icone nom="telecharger" taille={20} />Télécharger le PDF</button>
      </div>
    </Feuille>
  );
}
