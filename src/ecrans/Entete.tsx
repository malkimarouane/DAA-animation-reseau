import type { Profil } from '../domain/types';
import { Icone } from './icones';

export function Entete({ profil, onDeconnexion }: { profil: Profil; onDeconnexion?: () => void }) {
  return (
    <header className="hd">
      <img className="hd-logo" src="/logo.png" alt="DAR AL AMANE" />
      <div className="hd-c">
        <div className="hd-t">Animation du réseau</div>
        <div className="hd-id">{profil.nom} · {profil.agence}</div>
      </div>
      <div className="hd-u">
        {onDeconnexion && (
          <button className="hd-out" onClick={onDeconnexion} aria-label="Déconnexion" title="Déconnexion">
            <Icone nom="sortie" taille={20} />
          </button>
        )}
      </div>
    </header>
  );
}
