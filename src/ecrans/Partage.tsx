// Bouton « Partager » et sa feuille de partage : partage natif du téléphone
// (avec le PDF ou le visuel quand le navigateur le permet), puis WhatsApp,
// e-mail, SMS et copie du message en repli.

import { useEffect, useState } from 'react';
import { lienEmail, lienSms, lienWhatsApp, type Partage } from '../domain/partage';
import { telechargerBlob } from '../outils/visuels';
import { Icone } from './icones';

export interface FichierAPartager {
  nom: string;
  /** « le PDF », « le visuel »… */
  libelle: string;
  preparer: () => Promise<Blob>;
}

interface Props {
  libelle: string;
  partage: Partage;
  fichier?: FichierAPartager;
  disabled?: boolean;
  primaire?: boolean;
}

export function BoutonPartager({ libelle, partage, fichier, disabled, primaire }: Props) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <button className={`btn ${primaire ? 'bp' : 'bs'}`} disabled={disabled} onClick={() => setOuvert(true)}>
        <Icone nom="partager" taille={20} />{libelle}
      </button>
      {ouvert && <FeuillePartage partage={partage} fichier={fichier} onFermer={() => setOuvert(false)} />}
    </>
  );
}

async function copier(texte: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(texte); return true; } catch { /* repli ci-dessous */ }
  const zone = document.createElement('textarea');
  zone.value = texte; zone.setAttribute('readonly', ''); zone.style.position = 'fixed'; zone.style.opacity = '0';
  document.body.appendChild(zone); zone.select();
  const ok = document.execCommand('copy');
  zone.remove();
  return ok;
}

function FeuillePartage({ partage, fichier, onFermer }: { partage: Partage; fichier?: FichierAPartager; onFermer: () => void }) {
  const [fic, setFic] = useState<File | null>(null);
  const [erreurFichier, setErreurFichier] = useState(false);
  const [info, setInfo] = useState('');
  const natif = typeof navigator.share === 'function';
  const avecFichier = !!fic && !!navigator.canShare?.({ files: [fic] });

  // Le fichier est préparé dès l'ouverture : sur iPhone, le partage doit suivre
  // immédiatement le toucher, sans calcul intermédiaire.
  useEffect(() => {
    if (!fichier) return;
    let actif = true;
    fichier.preparer()
      .then((b) => { if (actif) setFic(new File([b], fichier.nom, { type: b.type })); })
      .catch(() => { if (actif) setErreurFichier(true); });
    return () => { actif = false; };
    // préparé une seule fois, à l'ouverture de la feuille
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const partagerNatif = async () => {
    try {
      if (avecFichier && fic) await navigator.share({ files: [fic], title: partage.titre, text: partage.texte });
      else await navigator.share({ title: partage.titre, text: partage.texte });
      onFermer();
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setInfo('Partage impossible : choisissez un canal ci-dessous.');
    }
  };

  const enPreparation = !!fichier && !fic && !erreurFichier;
  return (
    <div className="dlg" role="dialog" aria-modal="true" aria-label={partage.titre} onClick={onFermer}>
      <div className="dlg-c" onClick={(e) => e.stopPropagation()}>
        <div className="dlg-t">Partager</div>
        <div className="pt-msg">{partage.texte}</div>
        {natif && (
          <button className="btn bp" disabled={enPreparation} onClick={() => void partagerNatif()}>
            <Icone nom="partager" taille={20} />
            {enPreparation ? 'Préparation…' : avecFichier ? `Partager avec ${fichier?.libelle}` : 'Partager…'}
          </button>
        )}
        <div className="pt-g">
          <a className="pt-b wa" href={lienWhatsApp(partage.texte)} target="_blank" rel="noopener noreferrer">
            <Icone nom="whatsapp" taille={24} />WhatsApp
          </a>
          <a className="pt-b" href={lienEmail(partage.titre, partage.texte)}><Icone nom="courriel" taille={24} />E-mail</a>
          <a className="pt-b" href={lienSms(partage.texte)}><Icone nom="message" taille={24} />SMS</a>
          <button className="pt-b" onClick={() => void copier(partage.texte).then((ok) =>
            setInfo(ok ? 'Message copié : collez-le dans la conversation de votre choix.' : 'Copie impossible sur cet appareil.'))}>
            <Icone nom="copier" taille={24} />Copier
          </button>
        </div>
        {fichier && fic && !avecFichier && (
          <button className="lk" onClick={() => telechargerBlob(fichier.nom, fic)}>
            Télécharger {fichier.libelle} pour le joindre
          </button>
        )}
        {info && <div className="al g" role="status" style={{ marginTop: 10 }}>{info}</div>}
        {!navigator.onLine && (
          <div className="note">Hors connexion : le message partira dès le retour du réseau depuis la messagerie.</div>
        )}
        <div className="dlg-a" style={{ marginTop: 12 }}>
          <button className="btn bs" onClick={onFermer}>Fermer</button>
        </div>
      </div>
    </div>
  );
}
