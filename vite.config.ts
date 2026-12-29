import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En GitHub Pages la app vive en /<nombre-del-repositorio>/.
// La variable BASE_URL la pone el flujo de GitHub Actions; en tu compu queda en "/".
export default defineConfig({
  base: process.env.BASE_URL ?? '/',
  plugins: [react()],
  server: { port: 5173 },
});
