import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // En produccion el servidor sirve el mando bajo /mando.
  base: './',
  server: {
    port: 5274,
    // Imprescindible: el telefono entra por la IP de la red local, no por
    // localhost, asi que Vite tiene que escuchar en todas las interfaces.
    host: true,
  },
  build: {
    outDir: 'dist',
    target: 'es2020',
  },
});
