// « Simulateur DAR AL AMANE » : application installable destinée aux vendeurs des
// showrooms, servie sous /simu/. Indépendante de l'application interne : manifeste,
// icône et cache distincts, sans mot de passe. Seuls appels serveur : identité du vendeur
// et nombre de simulations (simu/vendeur.ts).
// Se construit après l'application interne (voir « build » dans package.json).
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * iPhone : avec un manifeste, l'application installée s'ouvre toujours sur start_url et perd le
 * jeton du QR personnel (sa mémoire est séparée de celle de Safari). Sans manifeste, iOS retient
 * l'adresse de la page, jeton compris. Le manifeste n'est donc déclaré que sur les autres appareils.
 */
const manifesteHorsIphone: Plugin = {
  name: 'manifeste-hors-iphone',
  enforce: 'post',
  transformIndexHtml: {
    order: 'post',
    handler: (html) => html.replace(/<link rel="manifest" href="([^"]+)"[^>]*>/, (_, href: string) =>
      `<script>if(!(/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1))){var l=document.createElement('link');l.rel='manifest';l.href='${href}';document.head.appendChild(l)}</script>`),
  },
};

export default defineConfig({
  root: 'simu',
  envDir: '..',
  base: '/simu/',
  build: { outDir: '../dist/simu', emptyOutDir: true },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        id: '/simu/',
        name: 'Simulateur DAR AL AMANE',
        short_name: 'Simulateur DAA',
        description: 'La mensualité Mourabaha Auto de votre client, en quelques secondes.',
        lang: 'fr',
        start_url: '/simu/',
        scope: '/simu/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#F0EDDE',
        theme_color: '#FFFFFF',
        icons: [
          { src: 'icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icone-masque-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        navigateFallback: '/simu/index.html',
      },
    }),
    manifesteHorsIphone,
  ],
});
