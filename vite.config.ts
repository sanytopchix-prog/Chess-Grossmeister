import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';
import {APP_RELEASE_NOTES, APP_VERSION} from './src/utils/appVersion.ts';
import {buildOfflineHtml, type OfflineAssetImage} from './src/utils/offlineBundle.ts';

const BUILD_ID = `${APP_VERSION}-${Date.now().toString(36)}`;

export default defineConfig(() => {
  return {
    define: {
      __APP_VERSION__: JSON.stringify(APP_VERSION),
      __BUILD_ID__: JSON.stringify(BUILD_ID),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png'],
        manifest: {
          id: '/',
          name: 'Гроссмейстер — Шахматный клуб',
          short_name: 'Гроссмейстер',
          description: 'Шахматы для ПК и Android: боты, учителя, задачи недели и месяца, и рейтинг клуба.',
          theme_color: '#0E141B',
          background_color: '#0E141B',
          display: 'standalone',
          orientation: 'any',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,woff2}'],
          globIgnores: ['**/grossmeister-offline.html', '**/version.json'],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const rootDir = import.meta.dirname;
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }

          // Also emit a self-contained single-file HTML build for offline download
          const indexPath = path.join(distDir, 'index.html');
          const assetsDir = path.join(distDir, 'assets');
          if (fs.existsSync(indexPath) && fs.existsSync(assetsDir)) {
            const indexHtml = fs.readFileSync(indexPath, 'utf8');
            const assetFiles = fs.readdirSync(assetsDir);
            const cssFile = assetFiles.find((f) => f.endsWith('.css'));
            const jsFile = assetFiles.find((f) => f.endsWith('.js'));
            if (cssFile && jsFile) {
              const cssText = fs.readFileSync(path.join(assetsDir, cssFile), 'utf8');
              const jsText = fs.readFileSync(path.join(assetsDir, jsFile), 'utf8');
              const imagesDir = path.join(srcAssets, 'images');
              const images: OfflineAssetImage[] = [];
              if (fs.existsSync(imagesDir)) {
                for (const fileName of fs.readdirSync(imagesDir)) {
                  if (!/\.(jpe?g|png|webp)$/i.test(fileName)) continue;
                  const mimeType = fileName.endsWith('.png')
                    ? 'image/png'
                    : fileName.endsWith('.webp')
                      ? 'image/webp'
                      : 'image/jpeg';
                  const base64 = fs.readFileSync(path.join(imagesDir, fileName)).toString('base64');
                  images.push({
                    publicPath: `/src/assets/images/${fileName}`,
                    mimeType,
                    base64,
                  });
                }
              }
              const iconPath = path.resolve(rootDir, 'public/icon.svg');
              const iconSvgBase64 = fs.existsSync(iconPath)
                ? fs.readFileSync(iconPath).toString('base64')
                : undefined;

              const offlineHtml = buildOfflineHtml({
                indexHtml,
                cssText,
                jsText,
                images,
                iconSvgBase64,
              });
              fs.writeFileSync(path.join(distDir, 'grossmeister-offline.html'), offlineHtml, 'utf8');
            }
          }

          if (fs.existsSync(distDir)) {
            fs.writeFileSync(
              path.join(distDir, 'version.json'),
              JSON.stringify(
                {
                  version: APP_VERSION,
                  buildId: BUILD_ID,
                  title: APP_RELEASE_NOTES.title,
                  highlights: APP_RELEASE_NOTES.highlights,
                },
                null,
                2
              ),
              'utf8'
            );
          }
        },
      },
    ],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react', 'chess.js'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
