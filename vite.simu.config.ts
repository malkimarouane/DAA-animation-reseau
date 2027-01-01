// « Simulateur DAR AL AMANE » : application installable destinée aux vendeurs des
// showrooms, servie sous /simu/. Indépendante de l'application interne : manifeste,
// icône et cache distincts, aucune connexion. Seul appel serveur : le compteur anonyme.
// Se construit après l'application interne (voir « build » dans package.json).
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  root: 'simu',
  base: '/simu/',
  envDir: '..', // .env.production est à la racine du dépôt (adresse du compteur)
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
  ],
});
