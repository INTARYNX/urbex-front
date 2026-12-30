import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// Le proxy évite le CORS et le certificat auto-signé de l'API Splunk.
export default defineConfig({
  plugins: [svelte()],
  server: {
    port: 5180,
    proxy: {
      '/services': { target: process.env.SPLUNK_URL ?? 'https://localhost:8089', secure: false, changeOrigin: true },
      // Retour d'un fournisseur d'identité.
      '/saml/': { target: process.env.SPLUNK_URL ?? 'https://localhost:8089', secure: false },
      // Fichiers des apps : Splunk Web les sert sur son port, urbex avec son API.
      '^/en-US/static/app/': { target: process.env.SPLUNK_WEB_URL ?? process.env.SPLUNK_URL ?? 'http://localhost:8000', secure: false, changeOrigin: true },
    },
  },
});
