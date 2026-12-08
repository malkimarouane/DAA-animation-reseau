// Contrôle de présence au début de la visite (RM-05 révisée : 100 m).
// Fonctionne en mode avion : la mesure GPS et le calcul se font sur le
// téléphone, le résultat part avec la visite à la synchronisation.

import { useState } from 'react';
import { evaluerPresence, presenceImpossible, SEUIL_PRESENCE_M } from '../domain/reseau';
import type { Presence, Showroom, VisiteEnCours } from '../domain/types';
import { mesurerPosition, type ErreurMesure } from '../lib/geoloc';
import { heureFR } from './commun';
import { Icone } from './icones';

function distanceTexte(m: number): string {
  return m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
}

/** Libellé court et classe de pastille d'un résultat. */
export function libellePresence(p: Pick<Presence, 'statut'> | null | undefined): { texte: string; classe: string } {
  switch (p?.statut) {
    case 'present': return { texte: 'Présent', classe: 'tv' };
    case 'hors_perimetre': return { texte: 'Hors périmètre', classe: 'tt' };
    case 'non_verifiable': return { texte: 'Non vérifiable', classe: 'tg' };
    default: return { texte: 'Non effectué', classe: 'tg' };
  }
}

function explication(p: Presence): string {
  const prec = p.precision_m ? ` (précision ± ${p.precision_m} m)` : '';
  switch (p.statut) {
    case 'present':
      return `Vous êtes à ${distanceTexte(p.distance_m ?? 0)} du point de vente${prec}.`;
    case 'hors_perimetre':
      return `Vous êtes à ${distanceTexte(p.distance_m ?? 0)} du point de vente, au-delà de ${SEUIL_PRESENCE_M} m${prec}. Rapprochez-vous du showroom puis réessayez.`;
    default:
      switch (p.motif) {
        case 'coordonnees_absentes':
          return p.position_proposee
            ? `Ce point de vente n'a pas encore de coordonnées. Votre position${prec} sera proposée à la direction comme position du showroom.`
            : `Ce point de vente n'a pas encore de coordonnées et la mesure${prec} est trop imprécise pour les proposer. Réessayez près de l'entrée, à découvert.`;
        case 'precision_insuffisante':
          return `Signal GPS trop imprécis${prec}. Approchez-vous d'une vitrine ou sortez quelques secondes, puis réessayez.`;
        case 'refus':
          return "Accès à la position refusé. Autorisez la localisation pour cette application dans les réglages du téléphone.";
        default:
          return 'Position indisponible sur cet appareil. La visite reste enregistrable.';
      }
  }
}

export function ControlePresence({ visite, showroom, onChange }: {
  visite: VisiteEnCours; showroom: Showroom; onChange: (v: VisiteEnCours) => void;
}) {
  const [mesure, setMesure] = useState<{ precision: number | null } | null>(null);
  const p = visite.presence;
  const fait = !!p?.statut;
  const lib = libellePresence(p);

  const confirmer = async () => {
    setMesure({ precision: null });
    let r: Presence;
    try {
      const m = await mesurerPosition((precision) => setMesure({ precision }));
      r = evaluerPresence(m, { lat: showroom.lat, lng: showroom.lng });
    } catch (e) {
      r = presenceImpossible((e as ErreurMesure) === 'refus' ? 'refus' : 'indisponible');
    }
    setMesure(null);
    onChange({ ...visite, presence: r });
  };

  return (
    <div className="card presence" style={{ marginTop: 14 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <span className={`iti${p?.statut === 'present' ? '' : ' o'}`}><Icone nom="position" /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
            <div className="ct" style={{ fontSize: 15 }}>Présence au point de vente</div>
            {fait && <span className={`tag ${lib.classe}`}>{lib.texte}</span>}
          </div>
          {!fait && !mesure && (
            <div className="cm">À faire en arrivant : votre position est comparée à celle du showroom (périmètre de {SEUIL_PRESENCE_M} m). Seuls le résultat et la distance sont conservés.</div>
          )}
          {mesure && (
            <div className="cm" aria-live="polite">
              Localisation en cours{mesure.precision !== null ? ` — précision ± ${mesure.precision} m` : '…'}
            </div>
          )}
          {fait && !mesure && p && (
            <div className="cm" aria-live="polite">
              {explication(p)}
              {p.presence_at && <> Mesure de {heureFR(p.presence_at)}.</>}
            </div>
          )}
        </div>
      </div>
      {!mesure && p?.statut !== 'present' && (
        <button className={`btn ${fait ? 'bs' : 'bp'}`} style={{ marginTop: 12 }} onClick={() => void confirmer()}>
          <Icone nom="position" taille={20} />{fait ? 'Réessayer' : 'Confirmer ma présence'}
        </button>
      )}
    </div>
  );
}
