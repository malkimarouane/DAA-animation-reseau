import type { Profil } from '../domain/types';

export function Entete({ profil, onDeconnexion }: { profil: Profil; onDeconnexion?: () => void }) {
  return (
    <header className="hd">
      <img className="hd-logo" src="/logo.png" alt="DAR AL AMANE" />
      <div>
        <div className="hd-t">Animation du réseau</div>
        <div className="hd-s">DAR AL AMANE · Saham Bank</div>
      </div>
      <div className="hd-u">
        {profil.nom}<br />{profil.agence}
        {onDeconnexion && <button className="hd-out" onClick={onDeconnexion}>Déconnexion</button>}
      </div>
    </header>
  );
}
