import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  server: { watch: { ignored: ['**/build/**', '**/artifacts/**', '**/evidence/**'] } },
  build: { assetsInlineLimit: Number.POSITIVE_INFINITY, target: 'es2022' },
});
