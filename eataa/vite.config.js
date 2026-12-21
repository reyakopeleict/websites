import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // works from a domain root, a subfolder or a preview link
  build: { target: 'es2022', chunkSizeWarningLimit: 700 },
});
