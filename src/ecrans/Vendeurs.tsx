// Terrain : statut des vendeurs avant le passage et remise du QR personnel.

import { useMemo, useState } from 'react';
import { memeNom } from '../domain/protocole';
import { origineDiffusee } from '../domain/simulateur-vendeur';
import { STATUTS, urlVendeur, type VendeurTerrain } from '../domain/vendeurs';
import { inviterVendeur, useVendeurs } from '../lib/vendeurs';
import { cheminSvg, encoderQR } from '../outils/qr';
import { pluriel } from './commun';
import { Icone } from './icones';

const detail = (v: VendeurTerrain) => !v.ouvert ? 'N’a pas encore ouvert le simulateur' : v.simulations ? `${pluriel(v.simulations, 'simulation')} en 30 jours` : 'Aucune simulation en 30 jours';

export function VendeursShowroom({ showroom_id, noms, lectureSeule }: { showroom_id: string; noms: string[]; lectureSeule?: boolean }) {
  const vendeurs = useVendeurs(showroom_id);
  return (
    <>
      {!vendeurs.length && <div className="vide" style={{ padding: 20 }}>Aucun vendeur n’a encore reçu le simulateur.</div>}
      {vendeurs.map((v) => (
        <div key={v.id} className="it" style={{ cursor: 'default' }}>
          <span className="iti"><Icone nom="calcul" /></span>
          <span className="itc"><span className="itt">{v.nom}</span><span className="its">{detail(v)}</span></span>
          <span className={`tag ${STATUTS[v.statut].tag}`}>{STATUTS[v.statut].libelle}</span>
        </div>
      ))}
      {!lectureSeule && <BoutonQrVendeur showroom_id={showroom_id} noms={noms} />}
    </>
  );
}

/** Une ligne en tête de visite : qui utilise vraiment le simulateur ici. */
export function ResumeVendeurs({ showroom_id }: { showroom_id: string }) {
  const vendeurs = useVendeurs(showroom_id);
  if (!vendeurs.length) return null;
  return (
    <div className="ve-res">
      <span className="lbl">Usage du simulateur ici</span>
      <div className="chips">
        {vendeurs.map((v) => <span key={v.id} className={`tag ${STATUTS[v.statut].tag}`}>{v.nom} · {v.statut === 'ambassadeur' ? 'ambassadeur' : v.simulations || 'silencieux'}</span>)}
      </div>
    </div>
  );
}

export function BoutonQrVendeur({ showroom_id, noms }: { showroom_id: string; noms: string[] }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <button className="btn bs" style={{ marginTop: 10 }} onClick={() => setOuvert(true)}><Icone nom="qr" taille={20} />Donner le simulateur à un vendeur</button>
      {ouvert && <QrVendeur showroom_id={showroom_id} noms={noms} onFermer={() => setOuvert(false)} />}
    </>
  );
}

function QrVendeur({ showroom_id, noms, onFermer }: { showroom_id: string; noms: string[]; onFermer: () => void }) {
  const vendeurs = useVendeurs(showroom_id);
  const [nom, setNom] = useState('');
  const [qr, setQr] = useState<{ nom: string; url: string } | null>(null);
  const propositions = useMemo(() => [...noms, ...vendeurs.map((v) => v.nom)].filter((n, i, l) => l.findIndex((x) => memeNom(x, n)) === i), [noms, vendeurs]);
  const dessin = useMemo(() => qr && cheminSvg(encoderQR(qr.url)), [qr]);
  const creer = (n: string) => setQr({ nom: n.trim(), url: urlVendeur(origineDiffusee(window.location.origin), inviterVendeur(showroom_id, n)) });
  return (
    <div className="dlg" role="dialog" aria-modal="true" aria-label="Donner le simulateur à un vendeur" onClick={onFermer}>
      <div className="dlg-c" onClick={(e) => e.stopPropagation()}>
        {qr && dessin ? (
          <>
            <div className="dlg-t">QR personnel de {qr.nom}</div>
            <div className="dlg-m">À scanner par {qr.nom} avec l’appareil photo de son téléphone, puis « Installer ». Ce QR ne sert qu’à cette personne.</div>
            <svg className="plvqr" width={230} height={230} viewBox={`0 0 ${dessin.taille} ${dessin.taille}`} role="img" aria-label={`QR personnel de ${qr.nom}`} shapeRendering="crispEdges">
              <rect width={dessin.taille} height={dessin.taille} fill="#fff" /><path d={dessin.d} fill="#262A2D" />
            </svg>
            <div className="dlg-a">
              <button className="btn bp" onClick={onFermer}><Icone nom="coche" taille={20} />C’est fait</button>
              <button className="btn bs" onClick={() => { setQr(null); setNom(''); }}>Un autre vendeur</button>
            </div>
          </>
        ) : (
          <>
            <div className="dlg-t">Donner le simulateur à un vendeur</div>
            <div className="dlg-m">Chaque vendeur reçoit son propre QR : son usage est ainsi compté à son nom.</div>
            {propositions.length > 0 && <div className="chips" style={{ marginBottom: 14 }}>{propositions.map((n) => <button key={n} className="chip" onClick={() => creer(n)}>{n}</button>)}</div>}
            <label className="lbl" htmlFor="ve-nom">Nom et prénom du vendeur</label>
            <input className="inp" id="ve-nom" maxLength={80} value={nom} onChange={(e) => setNom(e.target.value)} />
            <div className="dlg-a" style={{ marginTop: 14 }}>
              <button className="btn bp" disabled={nom.trim().length < 2} onClick={() => creer(nom)}><Icone nom="qr" taille={20} />Afficher son QR</button>
              <button className="btn bs" onClick={onFermer}>Fermer</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
