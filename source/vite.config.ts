import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

// fingerprint of the swarm engine, so browsers fetch a fresh copy whenever it changes
const engineVersion = createHash('sha1').update(readFileSync('public/swarm-engine.js')).digest('hex').slice(0, 10);

export default defineConfig(({ mode }) => ({
  base: './',
  define: { __ENGINE_VERSION__: JSON.stringify(engineVersion) },
  plugins: mode === 'single' ? [react(), tailwindcss(), viteSingleFile()] : [react(), tailwindcss()],
  build:
    mode === 'single'
      ? { target: 'es2020', outDir: 'dist-single' }
      : {
          target: 'es2020',
          rollupOptions: {
            output: {
              manualChunks: { motion: ['framer-motion'], react: ['react', 'react-dom'] },
            },
          },
        },
}));
