import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // The browser calls /api/*; Vite forwards it to the IRIMS server (Tier 2).
    proxy: { '/api': 'http://localhost:4000' },
  },
});
