// Page publique du simulateur, ouverte par le QR code de la PLV (lot 3).
// Aucune connexion, aucun appel serveur, rien n'est enregistré.
import { Simulateur } from './Outils';

export function SimulateurPublic() {
  return (
    <>
      <header className="hd">
        <img className="hd-logo" src="/logo.png" alt="DAR AL AMANE" />
        <div>
          <div className="hd-t">Mourabaha Auto</div>
          <div className="hd-s">DAR AL AMANE · Saham Bank</div>
        </div>
      </header>
      <div className="bd" style={{ paddingBottom: 30 }}>
        <Simulateur publique />
        <div className="card" style={{ marginTop: 14 }}>
          <div className="ct" style={{ fontSize: 14.5 }}>Votre véhicule, financé sans intérêt</div>
          <div className="cm">Accord sous 24 heures. Demandez votre offre à votre conseiller ou dans une agence DAR AL AMANE.</div>
        </div>
      </div>
    </>
  );
}
