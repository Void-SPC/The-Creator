import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** `12u` in CSS is 12 design units; the page scales them so one layout fits every landscape screen. */
const units = { postcssPlugin: 'units', Declaration(d: { value: string }) { if (/\du\b/.test(d.value) && !d.value.includes('url(')) d.value = d.value.replace(/(?<![\w#.-])(-?\d*\.?\d+)u(?!\w)/g, 'calc($1*var(--u))'); } };

// The whole game ships as one self-contained HTML file.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  css: { postcss: { plugins: [units] } },
  worker: { format: 'iife' },
  build: { target: 'es2022', assetsInlineLimit: 1e8, chunkSizeWarningLimit: 4000 },
});
