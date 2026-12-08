// Mesure GPS pour le contrôle de présence. Fonctionne hors connexion : le
// GPS du téléphone n'a pas besoin du réseau, et le calcul de distance se fait
// sur l'appareil à partir du référentiel en cache.

import type { Mesure } from '../domain/reseau';

export type ErreurMesure = 'refus' | 'indisponible';

/** Précision jugée suffisante pour s'arrêter tôt. */
const PRECISION_CIBLE_M = 20;
/** Durée maximale d'écoute du GPS. */
const DUREE_MAX_MS = 15000;

/**
 * Écoute le GPS en haute précision pendant au plus 15 s et rend la meilleure
 * mesure obtenue (la première est souvent imprécise). `onProgres` reçoit la
 * précision courante pour l'affichage.
 */
export function mesurerPosition(onProgres?: (precision_m: number) => void): Promise<Mesure> {
  return new Promise((resolve, reject: (e: ErreurMesure) => void) => {
    if (!('geolocation' in navigator)) { reject('indisponible'); return; }
    let meilleure: Mesure | null = null;
    let fini = false;
    const terminer = () => {
      if (fini) return;
      fini = true;
      navigator.geolocation.clearWatch(id);
      clearTimeout(minuteur);
      if (meilleure) resolve(meilleure);
      else reject('indisponible');
    };
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const m: Mesure = {
          lat: p.coords.latitude, lng: p.coords.longitude,
          precision_m: p.coords.accuracy, at: new Date(p.timestamp || Date.now()).toISOString(),
        };
        if (!meilleure || m.precision_m < meilleure.precision_m) meilleure = m;
        onProgres?.(Math.round(meilleure.precision_m));
        if (meilleure.precision_m <= PRECISION_CIBLE_M) terminer();
      },
      (e) => {
        if (fini) return;
        if (e.code === e.PERMISSION_DENIED) {
          fini = true;
          navigator.geolocation.clearWatch(id);
          clearTimeout(minuteur);
          reject('refus');
        }
        // POSITION_UNAVAILABLE / TIMEOUT : on continue d'écouter jusqu'au délai
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: DUREE_MAX_MS },
    );
    const minuteur = setTimeout(terminer, DUREE_MAX_MS);
  });
}
