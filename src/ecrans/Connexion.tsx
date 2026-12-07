import { useState, type FormEvent } from 'react';
import { connexion, type Session } from '../lib/auth';

export function Connexion({ onConnecte }: { onConnecte: (s: Session) => void }) {
  const [identifiant, setIdentifiant] = useState('');
  const [matricule, setMatricule] = useState('');
  const [visible, setVisible] = useState(false);
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    if (!identifiant.trim() || !matricule.trim()) {
      setErreur("Renseignez l'agence et le matricule.");
      return;
    }
    setEnvoi(true);
    setErreur('');
    try {
      onConnecte(await connexion(identifiant, matricule));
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
        {erreur && <div className="lg-err">{erreur}</div>}
        <div className="lg-fd">
          <label className="lbl" htmlFor="lg-id">Identifiant</label>
          <input className="inp" id="lg-id" name="username" placeholder="Agence et n° de compte (ex. Maârif 2)" autoComplete="username"
            autoCapitalize="characters" value={identifiant} onChange={(e) => setIdentifiant(e.target.value)} />
        </div>
        <div className="lg-fd">
          <label className="lbl" htmlFor="lg-pw">Mot de passe</label>
          <div className="lg-pw">
            <input className="inp" id="lg-pw" name="password" type={visible ? 'text' : 'password'} placeholder="Matricule"
              autoComplete="current-password" value={matricule} onChange={(e) => setMatricule(e.target.value)} />
            <button type="button" className="lg-eye" onClick={() => setVisible(!visible)}>{visible ? 'Masquer' : 'Afficher'}</button>
          </div>
          <div className="lg-aide">Matricule à 4 chiffres remis par l'Animation Auto.</div>
        </div>
        <button className="btn bp" type="submit" style={{ marginTop: 22 }} disabled={envoi}>
          {envoi ? 'Connexion…' : 'Se connecter'}
        </button>
        <div className="lg-ft">Session conservée 30 jours sur cet appareil.<br />Usage interne — DAR AL AMANE, Saham Bank.</div>
      </form>
    </div>
  );
}
