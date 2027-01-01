// « Qui êtes-vous ? » : demandé une seule fois. Avec le QR personnel, seul le téléphone manque.
import { useMemo, useState } from 'react';
import { afficherTelephone, normaliserTelephone } from '../src/domain/vendeurs';
import { Icone } from '../src/ecrans/icones';
import type { Invitation, ShowroomPublic, Vendeur } from './vendeur';

export function Identification({ showrooms, invitation, onValider, onPasVendeur }: {
  showrooms: ShowroomPublic[]; invitation: Invitation | null; onValider: Vendeur['inscrire']; onPasVendeur: () => void;
}) {
  const [nom, setNom] = useState(invitation?.nom ?? '');
  const [tel, setTel] = useState('');
  const [ville, setVille] = useState('');
  const [showroom, setShowroom] = useState(invitation?.showroom_id ?? '');
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState('');
  const villes = useMemo(() => [...new Set(showrooms.map((s) => s.ville))], [showrooms]);
  const telephone = normaliserTelephone(tel);
  const complet = nom.trim().length >= 2 && !!showroom && !!telephone;

  const valider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!telephone) { setErreur('Saisissez un numéro marocain à 10 chiffres.'); return; }
    setEnvoi(true); setErreur('');
    try {
      await onValider({ nom, telephone, showroom_id: showroom, lieu: invitation?.lieu ?? showrooms.find((s) => s.id === showroom)?.nom ?? '' });
    } catch { setErreur('Ces informations ont été refusées. Vérifiez-les puis réessayez.'); setEnvoi(false); }
  };

  return (
    <main className="bd su">
      <form className="card su-id" onSubmit={(e) => void valider(e)}>
        <div className="dlg-t">{invitation ? `Bonjour ${invitation.nom.split(' ')[0]}` : 'Qui êtes-vous ?'}</div>
        <div className="dlg-m">
          Votre nom et votre numéro figureront sur le PDF remis au client, pour qu’il vous rappelle. {invitation ? '' : 'Demandé une seule fois.'}
        </div>
        {invitation ? (
          <div className="su-qui"><Icone nom="magasin" taille={20} /><span><b>{invitation.nom}</b>{invitation.lieu}</span></div>
        ) : (
          <>
            <label className="lbl" htmlFor="id-nom">Nom et prénom</label>
            <input className="inp" id="id-nom" autoComplete="name" maxLength={80} value={nom} onChange={(e) => setNom(e.target.value)} />
            <label className="lbl" htmlFor="id-ville">Ville</label>
            <select className="inp" id="id-ville" value={ville} onChange={(e) => { setVille(e.target.value); setShowroom(''); }}>
              <option value="">Choisir</option>{villes.map((v) => <option key={v}>{v}</option>)}
            </select>
            <label className="lbl" htmlFor="id-sr">Votre showroom</label>
            <select className="inp" id="id-sr" value={showroom} disabled={!ville} onChange={(e) => setShowroom(e.target.value)}>
              <option value="">{ville ? 'Choisir' : 'Choisissez d’abord la ville'}</option>
              {showrooms.filter((s) => s.ville === ville).map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}
            </select>
          </>
        )}
        <label className="lbl" htmlFor="id-tel">Votre téléphone</label>
        <input className="inp" id="id-tel" type="tel" autoComplete="tel" inputMode="tel" placeholder="06 12 34 56 78" value={tel}
          onChange={(e) => { setTel(e.target.value); setErreur(''); }} onBlur={() => { if (telephone) setTel(afficherTelephone(telephone)); }} />
        {erreur && <div className="su-err" role="alert">{erreur}</div>}
        <button className="btn bp" disabled={envoi || (!complet && !(nom && showroom && tel))}>{envoi ? 'Un instant…' : 'Ouvrir le simulateur'}</button>
        <p className="note">
          DAR AL AMANE enregistre votre nom, votre numéro, votre showroom et votre utilisation du simulateur (dates et nombre de
          simulations et de PDF) pour animer son réseau. Aucune information sur vos clients n’est transmise.
        </p>
      </form>
      <button className="lien su-pv" onClick={onPasVendeur}>Je ne suis pas vendeur en showroom</button>
    </main>
  );
}
