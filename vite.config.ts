import fs from 'fs';
import os from 'os';
import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

import electron from 'vite-plugin-electron/simple'

/** Dev-only middleware that streams the generated 385-hymn .mrt archive from ~/Documents without bloating public/ or dist/. */
function devFullHymnsPlugin(): Plugin {
  return {
    name: 'dev-full-hymns-mrt',
    configureServer(server) {
      server.middlewares.use('/__dev-hymns-full.mrt', (_req, res, next) => {
        const mrtPath = path.join(os.homedir(), 'Documents', 'Гимны Надежды (1-385)', 'Гимны Надежды (1-385).mrt');
        if (!fs.existsSync(mrtPath)) return next();
        const stat = fs.statSync(mrtPath);
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Length', String(stat.size));
        fs.createReadStream(mrtPath).pipe(res);
      });
      server.middlewares.use('/__dev-mrta-proxy', async (req, res) => {
        try {
          const parsedUrl = new URL(req.url || '', 'http://localhost');
          const target = parsedUrl.searchParams.get('url') || '';
          if (!target.startsWith('https://github.com/borissmiyan/mirato-hymnals/')) {
            res.statusCode = 400;
            res.end('Forbidden proxy target');
            return;
          }
          const upstream = await fetch(target, { redirect: 'follow' });
          if (!upstream.ok) {
            res.statusCode = upstream.status;
            res.end(`Upstream HTTP ${upstream.status}`);
            return;
          }
          const buf = Buffer.from(await upstream.arrayBuffer());
          res.setHeader('Content-Type', 'application/octet-stream');
          res.setHeader('Content-Length', String(buf.length));
          res.end(buf);
        } catch (err) {
          res.statusCode = 502;
          res.end(String(err));
        }
      });
    },
  };
}

const DEV_WATCH_IGNORED = [
  '**/release/**',
  '**/website/**',
  '**/graphify-out/**',
  '**/.agents/**',
  '**/.planning/**',
  '**/dist/**',
  '**/dist-electron/**',
  '**/scratch/**',
  '**/docs/**',
  '**/build/**',
  '**/*.dmg',
  '**/*.mrta',
  '**/*.mrt',
];

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, '.', '');
  const electronWatch = command === 'serve' ? { exclude: DEV_WATCH_IGNORED } : undefined;
  return {
    appType: 'mpa',
    optimizeDeps: {
      entries: ['index.html', 'projector.html', 'remote.html', 'stage.html'],
    },
    server: {
      port: 3210,
      host: '0.0.0.0',
      watch: {
        ignored: DEV_WATCH_IGNORED,
      },
    },
    plugins: [
      devFullHymnsPlugin(),
      react(),
      tailwindcss(),
      ...(process.env.VITE_WEB_ONLY === '1' || process.env.VITEST ? [] : [electron({
        main: {
          // Shortcut of `build.lib.entry`.
          entry: 'electron/main.ts',
          vite: {
            build: {
              ...(electronWatch ? { watch: electronWatch } : {}),
              rollupOptions: {
                external: ['bufferutil', 'utf-8-validate']
              }
            }
          }
        },
        preload: {
          // Shortcut of `build.rollupOptions.input`.
          // Preload scripts may contain Web assets, so use the `build.rollupOptions.input` instead `build.lib.entry`.
          input: 'electron/preload.ts',
          vite: {
            build: {
              ...(electronWatch ? { watch: electronWatch } : {}),
              rollupOptions: {
                output: {
                  format: 'cjs',
                  entryFileNames: '[name].cjs',
                },
              },
            },
          },
        },
        // Ployfill the Electron and Node.js built-in modules for Renderer process.
        // See 👉 https://github.com/electron-vite/vite-plugin-electron-renderer
        renderer: {},
      })]),
    ],
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          projector: path.resolve(__dirname, 'projector.html'),
          remote: path.resolve(__dirname, 'remote.html'),
          stage: path.resolve(__dirname, 'stage.html'),
        },
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('/lucide-react/')) {
                return 'vendor-icons';
              }
              if (id.includes('/@ffmpeg/') || id.includes('/jszip/')) {
                return 'vendor-media';
              }
              if (id.includes('/i18next') || id.includes('/react-i18next/')) {
                return 'vendor-i18n';
              }
              if (id.includes('/react-world-flags/')) {
                return 'vendor-flags';
              }
              if (id.includes('/react-markdown/') || id.includes('/remark-') || id.includes('/rehype-') || id.includes('/micromark') || id.includes('/unified/') || id.includes('/mdast') || id.includes('/hast')) {
                return 'vendor-markdown';
              }
              if (id.includes('/@dnd-kit/')) {
                return 'vendor-dnd';
              }
              if (id.includes('/sql.js/')) {
                return 'vendor-sql';
              }
              if (id.includes('/react-router')) {
                return 'vendor-router';
              }
              if (
                id.includes('/react/') ||
                id.includes('/react-dom/') ||
                id.includes('/scheduler/') ||
                id.includes('/jotai/') ||
                id.includes('/zustand/') ||
                id.includes('/dexie/')
              ) {
                return 'vendor-core';
              }
            }
          },
        },
      },
    },
    define: {
      'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY)
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      }
    },
    // @ts-ignore
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.tsx'],
      include: ['src/**/*.{test,spec}.{ts,tsx}', 'electron/**/*.{test,spec}.{ts,tsx}'],
      coverage: {
        reporter: ['text', 'json', 'html'],
        exclude: ['node_modules/', 'src/test/setup.tsx'],
      },
    },
  };
});
