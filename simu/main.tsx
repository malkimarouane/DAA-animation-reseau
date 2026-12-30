import '@fontsource/open-sans/latin-400.css';
import '@fontsource/open-sans/latin-700.css';
import '../src/styles.css';
import './simu.css';
import './installation';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { CHEMIN_SIMU } from '../src/domain/simulateur-vendeur';
import { Simu } from './Simu';

if (!window.location.pathname.startsWith(CHEMIN_SIMU)) {
  // « /simu » sans barre finale est hors du périmètre de l'application : pas d'installation possible
  window.location.replace(CHEMIN_SIMU + window.location.search);
} else {
  registerSW({
    immediate: true,
    onRegisteredSW: (_url, r) => {
      // une application installée reste ouverte longtemps : vérifier les mises à jour à chaque retour
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine) void r?.update().catch(() => undefined);
      });
    },
  });
  createRoot(document.getElementById('root')!).render(<StrictMode><Simu /></StrictMode>);
}
