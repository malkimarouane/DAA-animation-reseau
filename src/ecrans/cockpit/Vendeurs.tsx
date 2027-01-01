// Cockpit Direction, onglet Vendeurs : l'usage réel du simulateur sur 30 jours
// désigne les ambassadeurs. Classement et seuils : serveur (vendeurs_classement).

import { useCallback, useEffect, useMemo, useState } from 'react';
import { joursDepuis } from '../../domain/reseau';
import { STATUTS, afficherTelephone, explication, type Classement, type StatutVendeur } from '../../domain/vendeurs';
import { chargerClassement } from '../../lib/vendeurs';
import { dateFR, heureFR, pluriel } from '../commun';
import { Icone } from '../icones';

const ORDRE: StatutVendeur[] = ['ambassadeur', 'encourager', 'silencieux'];

export function Vendeurs({ pret, onFiche }: { pret: boolean; onFiche: (id: string) => void }) {
  const [c, setC] = useState<Classement | null>(null);
  const [etat, setEtat] = useState<'chargement' | 'pret' | 'absent' | 'cache'>('chargement');
  const [erreur, setErreur] = useState('');
  const [statut, setStatut] = useState<StatutVendeur>('ambassadeur');
  const [ville, setVille] = useState('');

  const charger = useCallback(async () => {
    setErreur('');
    try {
      const r = await chargerClassement();
      if (!r) { setEtat('absent'); return; }
      setC(r.donnees); setEtat(r.depuisCache ? 'cache' : 'pret');
    } catch (e) { setErreur(e instanceof Error ? e.message : 'Classement indisponible.'); }
  }, []);
  useEffect(() => { if (pret) void charger(); }, [charger, pret]);

  const villes = useMemo(() => [...new Set((c?.vendeurs ?? []).map((v) => v.ville))].sort((a, b) => a.localeCompare(b, 'fr')), [c]);
  const perimetre = (c?.vendeurs ?? []).filter((v) => !ville || v.ville === ville);
  const liste = perimetre.filter((v) => v.statut === statut);
  const r = c?.reglages;

  return (
    <>
      <div className="ck-sur">Cockpit direction</div>
      <div className="titre">Vendeurs ambassadeurs</div>
      <div className="stitre">Ceux qui simulent sans qu’on le leur demande, sur les 30 derniers jours.</div>
      {erreur && <div className="al">{erreur} <button className="lien" onClick={() => void charger()}>Réessayer</button></div>}
      {etat === 'absent' && <div className="note">Disponible une fois les fonctions « vendeurs » installées sur le serveur.</div>}
      {etat === 'chargement' && !erreur && <div className="vide">Calcul du classement…</div>}
      {c && r && (
        <>
          {etat === 'cache' && <div className="sync"><span><b>Hors connexion</b> : classement du {dateFR(c.calcule_at)} à {heureFR(c.calcule_at)}</span></div>}
          <div className="ck-bandeau ve-b" role="group" aria-label="Statut">
            {ORDRE.map((s) => (
              <button key={s} className={statut === s ? 'on' : ''} aria-pressed={statut === s} onClick={() => setStatut(s)}>
                <b>{perimetre.filter((v) => v.statut === s).length}</b><span>{STATUTS[s].pluriel}</span>
              </button>
            ))}
          </div>
          {villes.length > 1 && (
            <select className="inp" aria-label="Ville" value={ville} onChange={(e) => setVille(e.target.value)} style={{ margin: '8px 0 4px' }}>
              <option value="">Toutes les villes</option>{villes.map((v) => <option key={v}>{v}</option>)}
            </select>
          )}
          <div style={{ marginTop: 12 }}>
            {!liste.length && (
              <div className="ck-vide">
                <span className="ck-vide-i"><Icone nom="contact" taille={22} /></span>
                <div className="ck-vide-t">{c.vendeurs.length ? 'Personne dans cette liste' : 'Aucun vendeur identifié pour l’instant'}</div>
                <div className="ck-vide-x">{c.vendeurs.length ? 'Touchez un autre chiffre ci-dessus.' : 'Les vendeurs apparaissent dès qu’un commercial leur donne un QR personnel ou qu’ils s’identifient dans le simulateur.'}</div>
              </div>
            )}
            {liste.map((v) => {
              const j = joursDepuis(v.derniere);
              const e = explication(v, r);
              return (
                <div key={v.id} className="card ve-l">
                  <div className="ve-h">
                    <button className="itc ve-n" onClick={() => onFiche(v.showroom_id)}>
                      <span className="itt">{v.nom}</span><span className="its">{v.lieu} · {v.ville}</span>
                    </button>
                    {v.telephone && <a className="hd-out" href={`tel:${v.telephone}`} aria-label={`Appeler ${v.nom}`}><Icone nom="telephone" taille={20} /></a>}
                  </div>
                  {v.simulations > 0 && (
                    <div className="ve-c">
                      <span><b>{v.simulations}</b> {v.simulations > 1 ? 'simulations' : 'simulation'}</span>
                      <span><b>{v.jours}</b> {v.jours > 1 ? 'jours différents' : 'jour'}</span>
                      <span><b>{v.pdf}</b> PDF {v.pdf > 1 ? 'envoyés' : 'envoyé'}</span>
                    </div>
                  )}
                  <div className="its">
                    {e}{e && v.derniere ? ' · ' : ''}{j !== null && (j === 0 ? 'Dernière simulation aujourd’hui' : `Dernière simulation il y a ${j} j`)}
                    {v.telephone && <> · {afficherTelephone(v.telephone)}</>}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="note">
            Ambassadeur : {pluriel(r.seuil_simulations, 'simulation')} ou plus en {r.periode_jours} jours, sur au moins {r.jours_differents} jours différents,
            dont une deux semaines ou plus après la visite. Les jours de visite ne comptent pas, et un même client compte une seule fois.
          </div>
          <div className="ck-maj"><Icone nom="horloge" taille={15} />Calculé le {dateFR(c.calcule_at)} à {heureFR(c.calcule_at)}<button className="lien" onClick={() => void charger()}>Actualiser</button></div>
        </>
      )}
    </>
  );
}
