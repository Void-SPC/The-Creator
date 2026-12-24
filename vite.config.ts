import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The whole game ships as one self-contained HTML file.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  worker: { format: 'iife' },
  build: { target: 'es2022', assetsInlineLimit: 1e8, chunkSizeWarningLimit: 4000 },
});
