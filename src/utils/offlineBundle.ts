export interface OfflineAssetImage {
  publicPath: string;
  mimeType: string;
  base64: string;
}

export interface BuildOfflineHtmlInput {
  indexHtml: string;
  cssText: string;
  jsText: string;
  images: OfflineAssetImage[];
  iconSvgBase64?: string;
}

export function escapeInlineScriptContent(jsText: string): string {
  return jsText.replace(/<\/script/gi, '<\\/script');
}

export function inlineAssetReferences(jsText: string, images: OfflineAssetImage[]): string {
  let output = jsText;
  for (const img of images) {
    const dataUri = `data:${img.mimeType};base64,${img.base64}`;
    output = output.split(img.publicPath).join(dataUri);
  }
  return output;
}

export function buildOfflineHtml(input: BuildOfflineHtmlInput): string {
  let html = input.indexHtml;

  // Remove PWA manifest, SW registration, and external icon links that won't resolve in file://
  html = html.replace(/<link[^>]*rel=["']manifest["'][^>]*>\s*/gi, '');
  html = html.replace(/<script[^>]*id=["']vite-plugin-pwa:register-sw["'][^>]*><\/script>\s*/gi, '');
  html = html.replace(/<link[^>]*rel=["'](?:apple-touch-icon|icon)["'][^>]*>\s*/gi, '');

  // Strip external Google Fonts links to avoid blocked/slow font loads offline (system/fallback fonts apply cleanly)
  html = html.replace(/<link[^>]*fonts\.googleapis\.com[^>]*>\s*/gi, '');
  html = html.replace(/<link[^>]*fonts\.gstatic\.com[^>]*>\s*/gi, '');

  // Remove compiled external asset tags
  html = html.replace(/<script[^>]*type=["']module["'][^>]*src=["'][^"']*\/assets\/[^"']+\.js["'][^>]*><\/script>\s*/gi, '');
  html = html.replace(/<link[^>]*rel=["']stylesheet["'][^>]*href=["'][^"']*\/assets\/[^"']+\.css["'][^>]*>\s*/gi, '');

  const iconTag = input.iconSvgBase64
    ? `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${input.iconSvgBase64}" />`
    : '';

  const inlinedJs = escapeInlineScriptContent(inlineAssetReferences(input.jsText, input.images));
  const headInjection = `${iconTag}\n    <style>${input.cssText}</style>\n  </head>`;

  html = html.replace('</head>', () => headInjection);

  const scriptTag = `\n    <script type="module">${inlinedJs}</script>\n  </body>`;
  html = html.replace('</body>', () => scriptTag);

  return html;
}
