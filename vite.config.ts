import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const buildVersion = new Date().toISOString();

function emitVersionJsonPlugin(): Plugin {
  return {
    name: 'emit-version-json',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ version: buildVersion }, null, 2),
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), emitVersionJsonPlugin()],
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(buildVersion),
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
