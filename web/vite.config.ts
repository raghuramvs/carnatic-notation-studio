import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // Supports GitHub Pages subpaths (e.g. /notation-translator/) via VITE_BASE_PATH,
  // defaulting to relative paths so static builds work anywhere.
  base: process.env.VITE_BASE_PATH || './',
  plugins: [react(), tailwindcss()],
});
