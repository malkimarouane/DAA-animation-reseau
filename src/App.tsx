import { useEffect, useState } from 'react';
import type { VisiteEnCours } from './domain/types';
import { deconnexion, sessionLocale, type Session } from './lib/auth';
import { useReseau } from './lib/donnees';
import { supabaseConfigure } from './lib/supabase';
import { Accueil } from './ecrans/Accueil';
import { Connexion } from './ecrans/Connexion';
import { Entete } from './ecrans/Entete';
import { Fiche } from './ecrans/Fiche';
import { Protocole } from './ecrans/Protocole';
import { Reseau } from './ecrans/Reseau';
import { nouvelleVisite } from './domain/protocole';

const CLE_VISITE = 'daa-visite-en-cours';

export function App() {
  const [session, setSession] = useState<Session | null>(() => sessionLocale());
  if (!session) return <Connexion onConnecte={setSession} />;
  return <Application session={session} onDeconnecte={() => setSession(null)} />;
}

type Onglet = 'visite' | 'reseau';

function Application({ session, onDeconnecte }: { session: Session; onDeconnecte: () => void }) {
  const reseau = useReseau(session.user_id);
  const [onglet, setOnglet] = useState<Onglet>('visite');
  const [fiche, setFiche] = useState<string | null>(null);
  const [flash, setFlash] = useState('');
  // la visite en cours survit à un rechargement ou à une fermeture de l'application
  const [visite, setVisite] = useState<VisiteEnCours | null>(() => {
    try { return JSON.parse(localStorage.getItem(CLE_VISITE) ?? 'null') as VisiteEnCours | null; } catch { return null; }
  });

  useEffect(() => {
    if (visite) localStorage.setItem(CLE_VISITE, JSON.stringify(visite));
    else localStorage.removeItem(CLE_VISITE);
  }, [visite]);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(''), 3200);
    return () => clearTimeout(t);
  }, [flash]);

  const demarrer = (showroom_id: string) => { setFiche(null); setVisite(nouvelleVisite(showroom_id)); window.scrollTo(0, 0); };

  const quitter = async () => {
    await deconnexion();
    onDeconnecte();
  };

  const showroomVisite = visite ? reseau.showrooms.find((s) => s.id === visite.showroom_id) : undefined;
  const showroomFiche = fiche ? reseau.showrooms.find((s) => s.id === fiche) : undefined;

  let corps;
  if (!reseau.pret) corps = <div className="vide">Chargement du référentiel…</div>;
  else if (visite && showroomVisite) {
    corps = (
      <Protocole
        visite={visite}
        showroom={showroomVisite}
        contactsConnus={reseau.contacts.filter((c) => c.showroom_id === visite.showroom_id)}
        visitesDuJour={reseau.visites}
        onChange={setVisite}
        onAbandon={() => setVisite(null)}
        onCloture={async (v) => {
          await reseau.consigner(v);
          setVisite(null);
          setOnglet('visite');
          setFlash(!supabaseConfigure
            ? 'Visite clôturée et enregistrée sur ce téléphone (mode démonstration).'
            : navigator.onLine
              ? 'Visite clôturée. Synchronisation en cours.'
              : 'Visite clôturée et conservée sur le téléphone. Elle sera envoyée au retour du réseau.');
        }}
      />
    );
  } else if (showroomFiche) {
    corps = <Fiche showroom={showroomFiche} reseau={reseau} onRetour={() => setFiche(null)} onDemarrer={demarrer} />;
  } else if (onglet === 'visite') {
    corps = <Accueil reseau={reseau} ville={session.profil.ville} onDemarrer={demarrer} />;
  } else {
    corps = <Reseau reseau={reseau} onFiche={setFiche} />;
  }

  const navigation = !visite && !fiche;
  return (
    <>
      {!supabaseConfigure && <div className="demo">Mode démonstration — aucune donnée n'est envoyée</div>}
      <Entete profil={session.profil} onDeconnexion={visite ? undefined : quitter} />
      <div className="bd">
        {flash && <div className="al g">{flash}</div>}
        {corps}
      </div>
      {navigation && (
        <nav className="nav">
          {([['visite', '◎', 'Visite'], ['reseau', '▤', 'Réseau']] as const).map(([k, i, l]) => (
            <button key={k} className={onglet === k ? 'on' : ''} onClick={() => setOnglet(k)}>
              <span className="ni">{i}</span>{l}
            </button>
          ))}
        </nav>
      )}
    </>
  );
}
