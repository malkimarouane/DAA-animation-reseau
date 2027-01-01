// Fiche showroom en lecture (lot 1) : statut, financeur, ancienneté,
// contacts, historique de mes passages (RM-11), verbatims.

import type { Showroom, VisiteLocale } from '../domain/types';
import type { Reseau } from '../lib/donnees';
import { Icone } from './icones';
import { VendeursShowroom } from './Vendeurs';
import { anciennete, dateFR, enRetard, groupeAffiche, heureFR, mmss, nomShowroom, pluriel } from './commun';

function resume(v: VisiteLocale) {
  const g = (n: number) => v.gestes.find((x) => x.geste === n);
  const g1 = g(1), g3 = g(3), g4 = g(4);
  return {
    contacts: g1?.realise ? ((g1.payload.contacts as unknown[]) ?? []).length : 0,
    demos: g3?.realise ? Number(g3.payload.demos ?? 0) : 0,
    verbatim: g4?.realise ? String(g4.payload.contenu ?? '') : '',
    attentes: g4?.realise ? ((g4.payload.attentes as string[]) ?? []) : [],
    duree: Math.max(0, Math.round((Date.parse(v.fin_at) - Date.parse(v.debut_at)) / 1000)),
  };
}

interface Props {
  showroom: Showroom;
  reseau: Reseau;
  onRetour: () => void;
  onDemarrer: (id: string) => void;
  /** Libellé du lien de retour : « Réseau » ou « Pilotage ». */
  retour?: string;
  /** Direction : consultation seule, pas de visite à démarrer. */
  lectureSeule?: boolean;
}

export function Fiche({ showroom: s, reseau, onRetour, onDemarrer, retour = 'Réseau', lectureSeule = false }: Props) {
  const j = anciennete(reseau, s);
  const contacts = reseau.contacts.filter((c) => c.showroom_id === s.id).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  const visites = reseau.visites.filter((v) => v.showroom_id === s.id);
  const verbatims = visites.map((v) => ({ v, r: resume(v) })).filter(({ r }) => r.verbatim);

  return (
    <>
      <button className="bk" onClick={onRetour}><Icone nom="retour" taille={20} />{retour}</button>
      <div className="card">
        <div className="ct">{nomShowroom(s)}</div>
        {s.point_de_vente && <div className="cm">{s.point_de_vente}</div>}
        <div className="cm">{groupeAffiche(s)} · {s.ville}</div>
        {s.adresse && <div className="cm">{s.adresse}</div>}
        <div className="chips" style={{ marginTop: 10 }}>
          <span className={`tag ${s.anime ? 'tv' : 'tg'}`}>{s.anime ? 'Site animé' : 'Non animé'}</span>
          <span className={`tag ${s.financeur === 'Aucun' ? 'tt' : 'tg'}`}>{s.financeur === 'Aucun' ? 'Sans financeur installé' : `Financeur : ${s.financeur}`}</span>
          <span className={`tag ${enRetard(j) ? 'tt' : 'tv'}`}>{j === null ? 'Jamais visité' : j === 0 ? "Dernier passage aujourd'hui" : `Dernier passage il y a ${j} j`}</span>
        </div>
      </div>
      {!lectureSeule && <button className="btn bp" style={{ marginBottom: 5 }} onClick={() => onDemarrer(s.id)}><Icone nom="visite" taille={20} />Démarrer une visite ici</button>}

      <div className="sect">Contacts en showroom</div>
      {!contacts.length && <div className="vide" style={{ padding: 20 }}>Aucun contact enregistré.<br />Le geste 1 alimente cette liste.</div>}
      {contacts.map((c) => (
        <div key={c.nom} className="it" style={{ cursor: 'default' }}>
          <span className="iti"><Icone nom="contact" /></span>
          <span className="itc"><span className="itt">{c.nom}</span><span className="its">{c.fonction}</span></span>
        </div>
      ))}

      <div className="sect">Vendeurs et simulateur</div>
      <VendeursShowroom showroom_id={s.id} noms={contacts.map((c) => c.nom)} lectureSeule={lectureSeule} />

      <div className="sect">Historique des passages</div>
      {!visites.length && <div className="vide" style={{ padding: 20 }}>Aucune visite consignée dans l'outil.</div>}
      {visites.map((v) => {
        const r = resume(v);
        return (
          <div key={v.id} className="card" style={{ padding: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
              <span style={{ fontSize: 13.5, fontWeight: 700 }}>{dateFR(v.debut_at)} · {heureFR(v.debut_at)}</span>
              <span className={`tag ${v.conforme ? 'tv' : 'tt'}`}>{v.conforme ? 'Conforme' : 'Partielle'}</span>
            </div>
            <div className="cm">
              {pluriel(r.contacts, 'contact')} · {pluriel(r.demos, 'démonstration')} · {mmss(r.duree)}
              {v.presence_statut === 'present' || (!v.presence_statut && v.presence_geo) ? ' · présence confirmée'
                : v.presence_statut === 'hors_perimetre' ? ` · hors périmètre (${v.distance_m ?? '?'} m)`
                : v.presence_statut === 'non_verifiable' ? ' · présence non vérifiable' : ''}
              {v.sync_status === 'pending' ? ' · en attente d\'envoi' : v.sync_status === 'erreur' ? ' · refusée par le serveur' : ''}
            </div>
          </div>
        );
      })}

      {verbatims.length > 0 && (
        <>
          <div className="sect">Verbatims recueillis</div>
          {verbatims.map(({ v, r }) => (
            <div key={v.id} className="vb">
              <div style={{ fontSize: 13.5, lineHeight: 1.55 }}>{r.verbatim}</div>
              <div className="chips" style={{ marginTop: 9 }}>
                {r.attentes.map((x) => <span key={x} className="tag tg">{x}</span>)}
                <span className="tag tg">{dateFR(v.debut_at)}</span>
              </div>
            </div>
          ))}
        </>
      )}
    </>
  );
}
