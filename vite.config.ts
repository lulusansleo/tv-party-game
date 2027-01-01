import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    // TV WebViews can lag years behind desktop Chrome.
    target: ['chrome80', 'safari14'],
    chunkSizeWarningLimit: 2000,
    rollupOptions: { input: ['index.html', 'tv.html'] },
  },
});
