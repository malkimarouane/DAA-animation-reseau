// §8.2 — le protocole en cinq gestes. Un seul geste ouvert à la fois ;
// la validation ouvre le suivant non traité.

import { useEffect, useState, type ReactNode } from 'react';
import {
  ajouterContact, ATTENTES, cloturer, declarerNonRealisable, estConforme, FONCTIONS, gestePeutEtreRealise,
  GESTES, gestesTraites, gesteSuivant, memeNom, NUMEROS, OBJECTIF_CONTACTS, peutCloturer, realiser, retirerContact,
  ajouterJours,
} from '../domain/protocole';
import { evaluerPresence, memeJour } from '../domain/reseau';
import type { Contact, EtatGestes, NumeroGeste, Showroom, VisiteCloturee, VisiteEnCours, VisiteLocale } from '../domain/types';
import { dateFR, groupeAffiche, mmss, nomShowroom, pluriel } from './commun';
import { Dialogue } from './Dialogue';
import { Simulateur } from './Outils';
import { Icone } from './icones';

interface Props {
  visite: VisiteEnCours;
  showroom: Showroom;
  contactsConnus: Contact[];
  visitesDuJour: VisiteLocale[];
  onChange: (v: VisiteEnCours) => void;
  onAbandon: () => void;
  onCloture: (v: VisiteCloturee) => Promise<void>;
}

export function Protocole({ visite, showroom, contactsConnus, visitesDuJour, onChange, onAbandon, onCloture }: Props) {
  const [ouvert, setOuvert] = useState<NumeroGeste | null>(() => gesteSuivant(visite, 5));
  const [secondes, setSecondes] = useState(0);
  const [geo, setGeo] = useState<{ ok: boolean; texte: string } | null>(null);
  const [dialogue, setDialogue] = useState<'abandon' | 'doublon' | null>(null);
  const [envoi, setEnvoi] = useState(false);
  // lot 3 : le simulateur s'ouvre par-dessus la visite, sans la perdre (geste 3)
  const [simulateur, setSimulateur] = useState(false);

  useEffect(() => {
    const maj = () => setSecondes(Math.max(0, Math.floor((Date.now() - Date.parse(visite.debut_at)) / 1000)));
    maj();
    const t = setInterval(maj, 1000);
    return () => clearInterval(t);
  }, [visite.debut_at]);

  const s = visite.saisie;
  const faits = gestesTraites(visite);
  const conforme = estConforme(visite);
  const restants = 5 - faits;

  const saisir = (f: (s: EtatGestes) => EtatGestes) => onChange({ ...visite, saisie: f(visite.saisie) });

  const valider = (n: NumeroGeste) => {
    const v = realiser(visite, n);
    onChange(v);
    setOuvert(gesteSuivant(v, n));
  };
  const sauter = (n: NumeroGeste, motif: string) => {
    const v = declarerNonRealisable(visite, n, motif);
    onChange(v);
    setOuvert(gesteSuivant(v, n));
  };

  const verifierPosition = () => {
    if (!navigator.geolocation) { setGeo({ ok: false, texte: 'Géolocalisation indisponible sur cet appareil.' }); return; }
    if (showroom.lat === null || showroom.lng === null) { setGeo({ ok: false, texte: 'Coordonnées du point de vente non renseignées.' }); return; }
    setGeo({ ok: true, texte: 'Localisation en cours…' });
    navigator.geolocation.getCurrentPosition(
      (p) => {
        // RM-05 : la position brute n'est jamais conservée
        const r = evaluerPresence({ lat: p.coords.latitude, lng: p.coords.longitude }, { lat: showroom.lat!, lng: showroom.lng! });
        onChange({ ...visite, presence: r });
        setGeo(r.presence_geo
          ? { ok: true, texte: `Présence confirmée — ${r.distance_m} m du point de vente.` }
          : { ok: false, texte: `Position à ${((r.distance_m ?? 0) / 1000).toFixed(1).replace('.', ',')} km du point de vente. Présence non confirmée.` });
      },
      () => setGeo({ ok: false, texte: 'Position refusée. La visite reste enregistrable.' }),
      { timeout: 8000, maximumAge: 60000 },
    );
  };

  const enregistrer = async () => {
    setDialogue(null);
    setEnvoi(true);
    try { await onCloture(cloturer(visite)); } finally { setEnvoi(false); }
  };

  const demanderCloture = () => {
    if (!peutCloturer(visite)) return; // RM-01
    // RM-12 : même showroom, même jour, même utilisateur → confirmation
    const doublon = visitesDuJour.some((v) => v.showroom_id === visite.showroom_id && memeJour(v.debut_at, new Date()));
    if (doublon) setDialogue('doublon');
    else void enregistrer();
  };

  const panneaux: Record<NumeroGeste, ReactNode> = {
    1: <Geste1 s={s} connus={contactsConnus} saisir={saisir} />,
    2: <Geste2 s={s} saisir={saisir} />,
    3: <Geste3 s={s} saisir={saisir} onSimulateur={() => { setSimulateur(true); window.scrollTo(0, 0); }} />,
    4: <Geste4 s={s} saisir={saisir} />,
    5: <Geste5 s={s} saisir={saisir} />,
  };

  if (simulateur) {
    return (
      <>
        <button className="bk" onClick={() => setSimulateur(false)}><Icone nom="retour" taille={20} />Retour à la visite</button>
        <Simulateur />
        <button className="btn bp" style={{ marginTop: 14 }} onClick={() => {
          saisir((e) => ({ ...e, g3: { ...e.g3, demos: e.g3.demos + 1 } }));
          setSimulateur(false);
        }}><Icone nom="coche" taille={20} />Compter cette simulation et revenir</button>
      </>
    );
  }

  return (
    <>
      <button className="bk" onClick={() => setDialogue('abandon')}><Icone nom="retour" taille={20} />Abandonner la visite</button>
      <div className="chr">
        <div className="chr-h">
          <div style={{ minWidth: 0 }}>
            <div className="chr-n">{nomShowroom(showroom)}</div>
            <div className="chr-r">{groupeAffiche(showroom)} · {showroom.ville}</div>
          </div>
          <div className="chr-t" aria-label="Durée de la visite"><Icone nom="horloge" taille={17} />{mmss(secondes)}</div>
        </div>
        <div className="prog" aria-hidden="true">
          {NUMEROS.map((n) => {
            const st = visite.traitements[n].statut;
            return <i key={n} className={st === 'realise' ? 'ok' : st === 'non_realisable' ? 'sk' : ouvert === n ? 'cur' : ''} />;
          })}
        </div>
        <div className="chl"><b>{pluriel(faits, 'geste')} sur 5</b>{restants > 0 ? ` · encore ${restants} à traiter` : ' · prêt à clôturer'}</div>
      </div>

      <div className="sp">
        {NUMEROS.map((n) => {
          const t = visite.traitements[n];
          const g = GESTES[n];
          const etat = t.statut === 'realise' ? ' ok' : t.statut === 'non_realisable' ? ' sk' : '';
          return (
            <div key={n} className={`ge${etat}${ouvert === n ? ' open' : ''}`}>
              <div className="gc">
                <button className="gh" onClick={() => setOuvert(ouvert === n ? null : n)} aria-expanded={ouvert === n}>
                  <span className="gn">{t.statut === 'realise' ? <Icone nom="coche" taille={18} /> : t.statut === 'non_realisable' ? '—' : n}</span>
                  <span style={{ minWidth: 0 }}>
                    <span className="ght">{g.titre}</span>
                    <span className="ghs">{t.statut === 'non_realisable' ? `Non réalisable — ${t.motif}` : t.statut === 'realise' ? 'Geste réalisé' : g.sousTitre}</span>
                  </span>
                  <span className="ghc"><Icone nom={ouvert === n ? 'haut' : 'bas'} /></span>
                </button>
                {ouvert === n && (
                  <div className="gb">
                    {panneaux[n]}
                    <div className="ga">
                      <button className="btn bp" disabled={!gestePeutEtreRealise(n, s)} onClick={() => valider(n)}>
                        <Icone nom="coche" taille={20} />{n === 5 ? 'Passage annoncé' : 'Geste réalisé'}
                      </button>
                      {g.motifNonRealisable && (
                        <button className="btn bq rouge" onClick={() => sauter(n, g.motifNonRealisable!)}>Non réalisable</button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="card" style={{ marginTop: 16, display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <span className="iti"><Icone nom="position" /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="ct" style={{ fontSize: 15 }}>Confirmer la présence</div>
          <div className="cm">Facultatif. Compare votre position au point de vente, sans conserver vos coordonnées.</div>
          {geo && <div className="note" style={{ color: geo.ok ? 'var(--vertF)' : 'var(--alerte)', fontWeight: 600 }}>{geo.texte}</div>}
          <button className="btn bs sm" style={{ marginTop: 12 }} onClick={verifierPosition}>Vérifier ma position</button>
        </div>
      </div>

      {faits === 5 && !conforme && (
        <div className="al"><Icone nom="alerte" taille={20} />Visite partielle : elle comptera dans les passages, pas dans les visites conformes au protocole.</div>
      )}
      <button className="btn bp" style={{ marginTop: 6 }} disabled={!peutCloturer(visite) || envoi} onClick={demanderCloture}>
        {restants === 0 ? <><Icone nom="coche" taille={20} />Clôturer la visite</> : `Encore ${pluriel(restants, 'geste')} à traiter`}
      </button>
      <div className="note" style={{ textAlign: 'center' }}>Les cinq gestes doivent être traités pour clôturer.</div>

      {dialogue === 'abandon' && (
        <Dialogue titre="Abandonner cette visite ?" message="La saisie en cours sera perdue. Rien ne sera enregistré."
          confirmer="Abandonner la visite" danger onConfirmer={onAbandon} onAnnuler={() => setDialogue(null)} />
      )}
      {dialogue === 'doublon' && (
        <Dialogue titre="Deuxième visite aujourd'hui" message={`Vous avez déjà consigné une visite chez ${nomShowroom(showroom)} aujourd'hui. Enregistrer quand même ce nouveau passage ?`}
          confirmer="Enregistrer quand même" annuler="Revenir à la visite" onConfirmer={() => void enregistrer()} onAnnuler={() => setDialogue(null)} />
      )}
    </>
  );
}

type Saisir = (f: (s: EtatGestes) => EtatGestes) => void;

function Geste1({ s, connus, saisir }: { s: EtatGestes; connus: Contact[]; saisir: Saisir }) {
  const [nom, setNom] = useState('');
  const [fonction, setFonction] = useState(FONCTIONS[0]);
  const n = s.g1.contacts.length;
  return (
    <>
      {connus.length > 0 && (
        <>
          <span className="lbl">Contacts enregistrés — appuyez pour confirmer la rencontre</span>
          <div className="chips" style={{ marginBottom: 14 }}>
            {connus.map((c) => {
              const on = s.g1.contacts.some((x) => memeNom(x.nom, c.nom));
              return (
                <button key={c.nom} className={`chip${on ? ' on' : ''}`}
                  onClick={() => saisir((e) => (on ? retirerContact(e, c.nom) : ajouterContact(e, c.nom, c.fonction, c.id ?? undefined)))}>
                  {c.nom}
                </button>
              );
            })}
          </div>
        </>
      )}
      <span className="lbl">Nouveau contact</span>
      <div className="r2">
        <input className="inp" placeholder="Nom et prénom" value={nom} onChange={(e) => setNom(e.target.value)} />
        <select className="inp" value={fonction} onChange={(e) => setFonction(e.target.value)}>
          {FONCTIONS.map((f) => <option key={f}>{f}</option>)}
        </select>
      </div>
      <button className="btn bs sm" style={{ marginTop: 10 }} disabled={!nom.trim()}
        onClick={() => {
          // RM-09 : un nom déjà connu sur ce showroom est rattaché, jamais dupliqué
          const existant = connus.find((c) => memeNom(c.nom, nom));
          saisir((e) => ajouterContact(e, existant?.nom ?? nom, existant?.fonction ?? fonction, existant?.id ?? undefined));
          setNom('');
        }}>
        <Icone nom="plus" taille={18} />Ajouter au CRM
      </button>
      {n > 0 && (
        // RM-03 : un seul contact suffit à valider, l'objectif affiché est deux
        <div className="note">{n} contact{n > 1 ? 's' : ''} retenu{n > 1 ? 's' : ''} — l'objectif du protocole est de {OBJECTIF_CONTACTS === 2 ? 'deux' : OBJECTIF_CONTACTS}.</div>
      )}
    </>
  );
}

function Geste2({ s, saisir }: { s: EtatGestes; saisir: Saisir }) {
  const L = [['carte', 'Carte de visite'], ['fiche', 'Fiche argumentaire'], ['plv', 'PLV en showroom']] as const;
  return (
    <>
      <span className="lbl">Supports déposés</span>
      <div className="chips">
        {L.map(([k, l]) => (
          <button key={k} className={`chip${s.g2.supports[k] ? ' on' : ''}`}
            onClick={() => saisir((e) => ({ ...e, g2: { supports: { ...e.g2.supports, [k]: !e.g2.supports[k] } } }))}>
            {l}
          </button>
        ))}
      </div>
    </>
  );
}

function Geste3({ s, saisir, onSimulateur }: { s: EtatGestes; saisir: Saisir; onSimulateur: () => void }) {
  const demos = (d: number) => saisir((e) => ({ ...e, g3: { ...e.g3, demos: Math.max(0, e.g3.demos + d) } }));
  return (
    <>
      <span className="lbl">Simulations déroulées devant un conseiller</span>
      <div className="compteur">
        <button className="btn bs rond" onClick={() => demos(-1)} disabled={s.g3.demos === 0} aria-label="Une simulation de moins"><Icone nom="moins" /></button>
        <span className="compteur-v" aria-live="polite">{s.g3.demos}</span>
        <button className="btn bs rond" onClick={() => demos(1)} aria-label="Une simulation de plus"><Icone nom="plus" /></button>
      </div>
      <span className="lbl">Véhicule utilisé pour la simulation</span>
      <input className="inp" placeholder="Modèle vendu par le conseiller" value={s.g3.modele}
        onChange={(e) => { const m = e.target.value; saisir((x) => ({ ...x, g3: { ...x.g3, modele: m } })); }} />
      {/* RM-04 */}
      <div className="note">Simulez sur un véhicule du showroom, jamais sur un exemple générique.</div>
      <button className="btn bs" style={{ marginTop: 14 }} onClick={onSimulateur}><Icone nom="calcul" taille={20} />Ouvrir le simulateur</button>
    </>
  );
}

function Geste4({ s, saisir }: { s: EtatGestes; saisir: Saisir }) {
  return (
    <>
      <span className="lbl">« Qu'est-ce qui vous manque aujourd'hui pour proposer DAR AL AMANE ? »</span>
      <textarea className="inp" placeholder="Réponse du conseiller, dans ses mots" value={s.g4.contenu}
        onChange={(e) => { const c = e.target.value; saisir((x) => ({ ...x, g4: { ...x.g4, contenu: c } })); }} />
      <span className="lbl" style={{ marginTop: 14 }}>Nature de l'attente</span>
      <div className="chips">
        {ATTENTES.map((a) => {
          const on = s.g4.attentes.includes(a);
          return (
            <button key={a} className={`chip${on ? ' on' : ''}`}
              onClick={() => saisir((x) => ({ ...x, g4: { ...x.g4, attentes: on ? x.g4.attentes.filter((y) => y !== a) : [...x.g4.attentes, a] } }))}>
              {a}
            </button>
          );
        })}
      </div>
    </>
  );
}

function Geste5({ s, saisir }: { s: EtatGestes; saisir: Saisir }) {
  const L = [[14, 'Dans 2 semaines'], [30, 'Dans 1 mois'], [45, 'Dans 6 semaines']] as const;
  const j = s.g5.dans_jours;
  return (
    <>
      <span className="lbl">Date annoncée au conseiller</span>
      <div className="chips">
        {L.map(([d, l]) => (
          <button key={d} className={`chip${j === d ? ' on' : ''}`} onClick={() => saisir((x) => ({ ...x, g5: { dans_jours: d } }))}>{l}</button>
        ))}
      </div>
      {j && <div className="note">Passage annoncé pour le {dateFR(ajouterJours(new Date(), j))}. Une alerte sera émise à l'échéance.</div>}
    </>
  );
}
