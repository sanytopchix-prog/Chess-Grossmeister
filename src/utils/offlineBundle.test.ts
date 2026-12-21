import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOfflineHtml,
  escapeInlineScriptContent,
  inlineAssetReferences,
} from './offlineBundle.ts';

test('inlines css, js, and asset images into a standalone html document', () => {
  const sampleHtml = `<!doctype html>
<html lang="ru">
  <head>
    <title>Гроссмейстер</title>
    <link rel="icon" type="image/svg+xml" href="/icon.svg" />
    <link href="https://fonts.googleapis.com/css2?family=Manrope" rel="stylesheet" />
    <script type="module" crossorigin src="/assets/index-123.js"></script>
    <link rel="stylesheet" crossorigin href="/assets/index-123.css">
    <link rel="manifest" href="/manifest.webmanifest">
    <script id="vite-plugin-pwa:register-sw" src="/registerSW.js"></script>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;

  const result = buildOfflineHtml({
    indexHtml: sampleHtml,
    cssText: 'body{background:#0E141B}',
    jsText: 'const hero="/src/assets/images/hero.jpg";const price="$&";console.log(hero,price);',
    images: [
      {
        publicPath: '/src/assets/images/hero.jpg',
        mimeType: 'image/jpeg',
        base64: 'AAAA',
      },
    ],
    iconSvgBase64: 'PHN2Zz48L3N2Zz4=',
  });

  assert.equal(result.includes('/assets/index-123.js'), false);
  assert.equal(result.includes('/assets/index-123.css'), false);
  assert.equal(result.includes('manifest.webmanifest'), false);
  assert.equal(result.includes('registerSW.js'), false);
  assert.equal(result.includes('<style>body{background:#0E141B}</style>'), true);
  assert.equal(result.includes('data:image/jpeg;base64,AAAA'), true);
  assert.equal(result.includes('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), true);
  assert.equal(result.includes('const price="$&";'), true);
});

test('escapes closing script tags safely in inlined bundles', () => {
  const escaped = escapeInlineScriptContent('const x = "</script><script>alert(1)</script>";');
  assert.equal(escaped.includes('</script'), false);
  assert.equal(escaped.includes('<\\/script'), true);
});

test('replaces multiple occurrences of image paths without corrupting dollar tokens', () => {
  const out = inlineAssetReferences(
    'a="/src/assets/images/a.jpg";b="/src/assets/images/a.jpg";',
    [{ publicPath: '/src/assets/images/a.jpg', mimeType: 'image/jpeg', base64: 'XYZ$1$$' }]
  );
  assert.equal(out, 'a="data:image/jpeg;base64,XYZ$1$$";b="data:image/jpeg;base64,XYZ$1$$";');
});
