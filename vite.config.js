import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const zetaSource = fileURLToPath(new URL('./node_modules/zetajs/source/', import.meta.url));
const zetaFiles = new Set(['zeta.js', 'zetaHelper.js']);

function zetaRuntimeAssets() {
  return {
    name: 'zeta-runtime-assets',
    configureServer(server) {
      server.middlewares.use('/zetajs', (request, response, next) => {
        const fileName = request.url?.split('?')[0].replace(/^\/+/, '');
        if (!zetaFiles.has(fileName)) return next();
        response.setHeader('Content-Type', 'text/javascript; charset=utf-8');
        response.end(readFileSync(resolve(zetaSource, fileName)));
      });
    },
    generateBundle() {
      for (const fileName of zetaFiles) {
        this.emitFile({
          type: 'asset',
          fileName: `zetajs/${fileName}`,
          source: readFileSync(resolve(zetaSource, fileName))
        });
      }
    }
  };
}

export default defineConfig({
  base: './',
  plugins: [zetaRuntimeAssets(), preact()],
  optimizeDeps: {
    exclude: ['zetajs', '@ffmpeg/ffmpeg', '@ffmpeg/util']
  }
});
