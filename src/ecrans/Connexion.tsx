import { useState, type FormEvent } from 'react';
import { connexion, type Session } from '../lib/auth';
import { AGENCES, PILOTAGE } from '../domain/agences';
import { CHEMIN_SIMU } from '../domain/simulateur-vendeur';
import { Icone } from './icones';

const CLE_AGENCE = 'daa-derniere-agence';
const CASA = AGENCES.filter((a) => a.ville === 'Casablanca');
const AUTRES = AGENCES.filter((a) => a.ville !== 'Casablanca');

export function Connexion({ onConnecte }: { onConnecte: (s: Session) => void }) {
  // l'agence n'est pas un secret : on la propose à nouveau à la prochaine connexion
  const [identifiant, setIdentifiant] = useState(() => localStorage.getItem(CLE_AGENCE) ?? '');
  const [matricule, setMatricule] = useState('');
  const [visible, setVisible] = useState(false);
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    if (!identifiant || !matricule.trim()) {
      setErreur("Choisissez votre agence et saisissez votre matricule.");
      return;
    }
    setEnvoi(true);
    setErreur('');
    try {
      const session = await connexion(identifiant, matricule);
      localStorage.setItem(CLE_AGENCE, identifiant);
      onConnecte(session);
    } catch (x) {
      setErreur(x instanceof Error ? x.message : 'Connexion impossible.');
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <div className="lg">
      <div className="lg-top">
        <img className="lg-logo" src="/logo.png" alt="DAR AL AMANE" />
        <div className="lg-t">Animation du réseau</div>
        <div className="lg-s">DAR AL AMANE · Saham Bank</div>
      </div>
      <form className="lg-f" onSubmit={soumettre} autoComplete="on" noValidate>
        <div className="lg-h">Connexion</div>
        <div className="lg-hs">Identifiez-vous pour consigner vos passages en showroom.</div>
        {erreur && <div className="lg-err" role="alert"><Icone nom="alerte" taille={18} />{erreur}</div>}
        <div className="lg-fd">
          <label className="lbl" htmlFor="lg-id">Agence</label>
          <select className="inp" id="lg-id" name="agence" value={identifiant} onChange={(e) => setIdentifiant(e.target.value)}>
            <option value="" disabled>Choisir votre agence</option>
            <optgroup label="Casablanca">
              {CASA.map((a) => <option key={a.slug} value={a.slug}>{a.libelle}</option>)}
            </optgroup>
            <optgroup label="Autres villes">
              {AUTRES.map((a) => <option key={a.slug} value={a.slug}>{a.libelle}</option>)}
            </optgroup>
            <optgroup label="Siège">
              <option value={PILOTAGE.slug}>{PILOTAGE.libelle}</option>
            </optgroup>
          </select>
        </div>
        <div className="lg-fd">
          <label className="lbl" htmlFor="lg-pw">Matricule</label>
          <div className="lg-pw">
            <input className="inp" id="lg-pw" name="password" type={visible ? 'text' : 'password'} placeholder="4 chiffres" inputMode="numeric" maxLength={8}
              autoComplete="current-password" value={matricule} onChange={(e) => setMatricule(e.target.value)} />
            <button type="button" className="lg-eye" onClick={() => setVisible(!visible)}>{visible ? 'Masquer' : 'Afficher'}</button>
          </div>
          <div className="lg-aide">Votre matricule personnel, remis par l'Animation Auto.</div>
        </div>
        <button className="btn bp" type="submit" style={{ marginTop: 26 }} disabled={envoi}>
          {envoi ? 'Connexion…' : <>Se connecter <Icone nom="chevron" taille={20} /></>}
        </button>
        {/* un vendeur arrivé ici par erreur trouve son application */}
        <a className="btn bs" href={CHEMIN_SIMU} style={{ marginTop: 12, textDecoration: 'none' }}>
          <Icone nom="calcul" taille={20} />Vendeur en showroom : ouvrir le simulateur
        </a>
        <div className="lg-ft">Session conservée 30 jours sur cet appareil.<br />Usage interne — DAR AL AMANE, Saham Bank.</div>
      </form>
    </div>
  );
}
