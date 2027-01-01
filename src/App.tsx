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
import { Pilotage } from './ecrans/Pilotage';
import { Outils } from './ecrans/Outils';
import { SimulateurPublic } from './ecrans/SimulateurPublic';
import { nouvelleVisite } from './domain/protocole';
import { Icone, type NomIcone } from './ecrans/icones';
import { Couverture, Equipe, Synthese, type OngletDirection } from './ecrans/cockpit/Cockpit';
import { Vendeurs } from './ecrans/cockpit/Vendeurs';
import { useCockpit } from './lib/cockpit';

const CLE_VISITE = 'daa-visite-en-cours';

const ONGLETS: readonly (readonly [Onglet, NomIcone, string])[] = [
  ['visite', 'visite', 'Visite'], ['reseau', 'reseau', 'Réseau'], ['pilotage', 'pilotage', 'Pilotage'], ['outils', 'outils', 'Outils'],
];

export function App() {
  // lot 3 : page publique du simulateur, ouverte par le QR code de la PLV
  if (window.location.pathname.replace(/\/$/, '') === '/simulateur') return <SimulateurPublic />;
  return <AppConnectee />;
}

function AppConnectee() {
  const [session, setSession] = useState<Session | null>(() => sessionLocale());
  if (!session) return <Connexion onConnecte={setSession} />;
  // la direction a son propre cockpit (4 onglets de pilotage) ; le terrain et les managers gardent l'application
  if (session.profil.role === 'direction') return <Direction session={session} onDeconnecte={() => setSession(null)} />;
  return <Application session={session} onDeconnecte={() => setSession(null)} />;
}

type Onglet = 'visite' | 'reseau' | 'pilotage' | 'outils';

/** RM-11 : le pilotage agrégé est réservé aux rôles manager et direction. */
const accesPilotage = (role: string) => role === 'manager' || role === 'direction';

function Application({ session, onDeconnecte }: { session: Session; onDeconnecte: () => void }) {
  const reseau = useReseau(session.user_id);
  const pilotage = accesPilotage(session.profil.role);
  // la direction arrive sur le pilotage ; le terrain sur la liste des visites (§8.1)
  const [onglet, setOnglet] = useState<Onglet>(session.profil.role === 'direction' ? 'pilotage' : 'visite');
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
    corps = <Fiche showroom={showroomFiche} reseau={reseau} onRetour={() => setFiche(null)} onDemarrer={demarrer}
      retour={onglet === 'pilotage' ? 'Pilotage' : 'Réseau'} />;
  } else if (onglet === 'visite') {
    corps = <Accueil reseau={reseau} ville={session.profil.ville} onDemarrer={demarrer} />;
  } else if (onglet === 'pilotage' && pilotage) {
    corps = <Pilotage onFiche={setFiche} />;
  } else if (onglet === 'outils') {
    corps = <Outils />;
  } else {
    corps = <Reseau reseau={reseau} onFiche={setFiche} />;
  }

  const navigation = !visite && !fiche;
  return (
    <>
      {!supabaseConfigure && <div className="demo">Mode démonstration — aucune donnée n'est envoyée</div>}
      <Entete profil={session.profil} onDeconnexion={visite ? undefined : quitter} />
      <div className="bd">
        {flash && <div className="al g" role="status"><Icone nom="coche" taille={20} />{flash}</div>}
        {corps}
      </div>
      {navigation && (
        <nav className="nav">
          {ONGLETS.filter(([k]) => k !== 'pilotage' || pilotage).map(([k, i, l]) => (
            <button key={k} className={onglet === k ? 'on' : ''} onClick={() => setOnglet(k)} aria-current={onglet === k ? 'page' : undefined}>
              <span className="ni"><Icone nom={i} /></span>{l}
            </button>
          ))}
        </nav>
      )}
    </>
  );
}

const ONGLETS_DIRECTION: readonly (readonly [OngletDirection, NomIcone, string])[] = [
  ['synthese', 'pilotage', 'Synthèse'], ['couverture', 'reseau', 'Couverture'], ['vendeurs', 'contact', 'Vendeurs'], ['equipe', 'visite', 'Équipe'],
];
const CLE_ONGLET_DIRECTION = 'daa-direction-onglet';

/** Cockpit Direction : quatre onglets dédiés au pilotage, consultation seule. */
function Direction({ session, onDeconnecte }: { session: Session; onDeconnecte: () => void }) {
  const reseau = useReseau(session.user_id);
  const d = useCockpit({ user_id: session.user_id, nom: session.profil.nom, agence: session.profil.agence }, supabaseConfigure || reseau.pret);
  const [onglet, setOnglet] = useState<OngletDirection>(() => {
    const o = sessionStorage.getItem(CLE_ONGLET_DIRECTION) as OngletDirection | null;
    return o && ONGLETS_DIRECTION.some(([k]) => k === o) ? o : 'synthese';
  });
  const [fiche, setFiche] = useState<string | null>(null);
  const showroomFiche = fiche ? reseau.showrooms.find((s) => s.id === fiche) : undefined;
  const aller = (o: OngletDirection) => { sessionStorage.setItem(CLE_ONGLET_DIRECTION, o); setOnglet(o); setFiche(null); window.scrollTo(0, 0); };
  const ouvrir = (id: string) => { setFiche(id); window.scrollTo(0, 0); };

  const quitter = async () => {
    await deconnexion();
    onDeconnecte();
  };

  let corps;
  if (showroomFiche) {
    corps = <Fiche showroom={showroomFiche} reseau={reseau} onRetour={() => setFiche(null)} onDemarrer={() => undefined}
      retour={ONGLETS_DIRECTION.find(([k]) => k === onglet)?.[2]} lectureSeule />;
  } else if (onglet === 'couverture') corps = <Couverture d={d} onFiche={ouvrir} />;
  else if (onglet === 'vendeurs') corps = <Vendeurs pret={supabaseConfigure || reseau.pret} onFiche={ouvrir} />;
  else if (onglet === 'equipe') corps = <Equipe d={d} />;
  else corps = <Synthese d={d} />;

  return (
    <>
      {!supabaseConfigure && <div className="demo">Mode démonstration — aucune donnée n'est envoyée</div>}
      <Entete profil={session.profil} onDeconnexion={quitter} />
      <div className="bd ck">{corps}</div>
      <nav className="nav">
        {ONGLETS_DIRECTION.map(([k, i, l]) => (
          <button key={k} className={onglet === k && !fiche ? 'on' : ''} onClick={() => aller(k)} aria-current={onglet === k ? 'page' : undefined}>
            <span className="ni"><Icone nom={i} /></span>{l}
          </button>
        ))}
      </nav>
    </>
  );
}
