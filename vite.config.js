import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Pone la URL pública del sitio (VITE_SITIO_URL) en las etiquetas de vista
 * previa de index.html. Las redes sociales exigen URLs absolutas; si no está
 * configurada, se quitan las etiquetas que la necesitan en vez de dejarlas rotas.
 */
function urlDelSitio(sitio) {
  const base = (sitio || '').trim().replace(/\/+$/, '');
  return {
    name: 'url-del-sitio',
    transformIndexHtml(html) {
      if (base) return html.replaceAll('__SITIO__', base);
      return html
        .split('\n')
        .filter((linea) => !linea.includes('__SITIO__'))
        .join('\n');
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), urlDelSitio(loadEnv(mode, process.cwd(), 'VITE_').VITE_SITIO_URL)],
  build: {
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          firebase: ['firebase/app', 'firebase/auth', 'firebase/database'],
          react: ['react', 'react-dom', 'react-router-dom'],
        },
      },
    },
  },
}));
