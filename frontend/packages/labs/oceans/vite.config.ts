import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import dts from 'vite-plugin-dts';
import {externalizeDeps} from 'vite-plugin-externalize-deps';

const srcDir = path.resolve(__dirname, 'src');

// In library build mode Vite cannot determine the deployment base URL, so
// ?url imports get inlined as data URIs. TFJS cannot resolve the .bin weight
// file relative to a data URI, so we emit both model files explicitly via a
// Rollup plugin and reference them at runtime via import.meta.url.
function emitModelAssets(): Plugin {
  return {
    name: 'emit-model-assets',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'assets/models/model.json',
        source: fs.readFileSync(
          path.resolve(__dirname, 'src/oceans/model.json'),
          'utf-8',
        ),
      });
      this.emitFile({
        type: 'asset',
        fileName: 'assets/models/group1-shard1of1.bin',
        source: fs.readFileSync(
          path.resolve(__dirname, 'src/oceans/group1-shard1of1.bin'),
        ),
      });
    },
  };
}

// In dev mode OceanObject.ts resolves model files via import.meta.url as
// src/oceans/assets/models/{file}, but the source files live one level up at
// src/oceans/{file}. Redirect those requests to the actual source location so
// TFJS can fetch the model without a build step.
function devModelAssets(): Plugin {
  return {
    name: 'dev-model-assets',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const prefix = '/src/oceans/assets/models/';
        if (req.url?.startsWith(prefix)) {
          const filename = req.url.slice(prefix.length).split('?')[0];
          req.url = `/src/oceans/${filename}`;
        }
        next();
      });
    },
  };
}

function emitOfflinePage(): Plugin {
  return {
    name: 'emit-offline-page',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const files = Object.values(bundle);
        const script = files.find(
          file => file.type === 'chunk' && file.isEntry,
        );
        const style = files.find(
          file => file.type === 'asset' && file.fileName.endsWith('.css'),
        );
        if (
          files.length !== 2 ||
          script?.type !== 'chunk' ||
          style?.type !== 'asset'
        ) {
          this.error(
            `Expected one script and one stylesheet, got ${Object.keys(bundle).join(', ')}.`,
          );
        }

        const template = fs.readFileSync(
          path.resolve(__dirname, 'index.html'),
          'utf8',
        );
        const html = template
          .replace(
            '</head>',
            () =>
              `<style>${style.source.toString().replace(/<\/style/gi, '<\\/style')}</style>\n</head>`,
          )
          .replace(
            '<script type="module" src="/src/bootstrap.ts"></script>',
            () =>
              `<script type="module">${script.code.replace(/<\/script/gi, '<\\/script')}</script>`,
          );
        this.emitFile({
          type: 'asset',
          fileName: 'ai-for-oceans.html',
          source: html,
        });
        delete bundle[script.fileName];
        delete bundle[style.fileName];
      },
    },
  };
}

export default defineConfig(({command, mode}) => ({
  publicDir: command === 'serve' ? 'public' : false,
  // Some bundled deps (TFJS, etc.) reference `global`; shim it for the browser.
  define: {
    global: 'globalThis',
  },
  plugins: [
    react(),
    ...(mode === 'offline'
      ? [emitOfflinePage()]
      : [
          emitModelAssets(),
          devModelAssets(),
          dts({tsconfigPath: './tsconfig.app.json', entryRoot: 'src'}),
          externalizeDeps({deps: false}),
        ]),
  ],
  resolve: {
    alias: [
      // The standalone app may first display an asset after the browser goes offline.
      {find: /^@\/(assets\/[^?]+)$/, replacement: `${srcDir}/$1?inline`},
      {find: '@', replacement: srcDir},
    ],
  },
  server: {
    allowedHosts: ['localhost-studio.code.org'],
  },
  build:
    mode === 'offline'
      ? {
          outDir: 'dist/offline',
          assetsInlineLimit: () => true,
          cssCodeSplit: false,
          modulePreload: false,
          rollupOptions: {
            input: path.join(srcDir, 'offline.ts'),
            output: {inlineDynamicImports: true},
          },
        }
      : {
          // Emptying dist mid-build breaks consumers watching it; on macOS webpack
          // never recovers (INF-2257). `turbo clean` empties it once per session.
          emptyOutDir: false,
          lib: {
            entry: ['src/index.ts'],
            name: 'oceans-lab',
            formats: ['es', 'cjs'],
          },
          rollupOptions: {
            output: [
              {
                format: 'es',
                entryFileNames: '[name].mjs',
                preserveModules: false,
                exports: 'named',
                dir: 'dist',
              },
              {
                format: 'cjs',
                entryFileNames: '[name].cjs',
                preserveModules: false,
                exports: 'named',
                dir: 'dist',
              },
            ],
          },
        },
}));
