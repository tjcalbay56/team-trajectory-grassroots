
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const base = '/team-trajectory-grassroots/';

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Team TraJectory Grassroots',
        short_name: 'TraJectory',
        description: 'Track & Field Athlete Management',
        theme_color: '#143c32',
        background_color: '#f5f7f5',
        display: 'standalone',
        start_url: base,
        scope: base,
        icons: [
          {
            src: `${base}pwa-192.png`,
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: `${base}pwa-512.png`,
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      }
    })
  ]
});
