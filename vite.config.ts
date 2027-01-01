import { defineConfig, loadEnv } from 'vite';

const SETTINGS = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_KEY', 'VITE_PHONE_URL'];

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd());
  const missing = mode === 'online' ? SETTINGS.filter((name) => !env[name]) : [];
  if (missing.length) throw new Error(`Set ${missing.join(', ')} in .env.online. See "Put it online" in README.md.`);
  return {
    build: {
      // TV WebViews can lag years behind desktop Chrome.
      target: ['chrome89', 'safari15'],
      chunkSizeWarningLimit: 2000,
      rollupOptions: { input: ['index.html', 'tv.html'] },
    },
  };
});
