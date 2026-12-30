import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// The proxy avoids CORS and the self-signed certificate of the Splunk API.
export default defineConfig({
  plugins: [svelte()],
  server: {
    port: 5180,
    proxy: {
      '/services': { target: process.env.SPLUNK_URL ?? 'https://localhost:8089', secure: false, changeOrigin: true },
      // Return from an identity provider.
      '/saml/': { target: process.env.SPLUNK_URL ?? 'https://localhost:8089', secure: false },
      // Files of the apps: Splunk Web serves them on its port, urbex with its API.
      '^/en-US/static/app/': { target: process.env.SPLUNK_WEB_URL ?? process.env.SPLUNK_URL ?? 'http://localhost:8000', secure: false, changeOrigin: true },
    },
  },
});
