import { defineConfig, loadEnv, type Plugin } from 'vite';

function seoCanonicalPlugin(siteUrl: string): Plugin {
  const cleanUrl = siteUrl.trim().replace(/\/+$/, '');
  return {
    name: 'seo-canonical-plugin',
    transformIndexHtml(html) {
      if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) {
        return html;
      }

      const fullUrl = `${cleanUrl}/`;
      const fullOgImage = `${cleanUrl}/assets/aistudio/Open_Graph_9d88c3ea.jpeg`;

      return html
        .replace(
          /<meta property="og:image" content="\/assets\/aistudio\/Open_Graph_9d88c3ea\.jpeg" \/>/,
          `<link rel="canonical" href="${fullUrl}" />\n  <meta property="og:url" content="${fullUrl}" />\n  <meta property="og:image" content="${fullOgImage}" />`,
        )
        .replace(
          /<meta name="twitter:image" content="\/assets\/aistudio\/Open_Graph_9d88c3ea\.jpeg" \/>/,
          `<meta name="twitter:image" content="${fullOgImage}" />`,
        )
        .replace(
          /"image": \["\/assets\/aistudio\/Open_Graph_9d88c3ea\.jpeg"\]/,
          `"image": ["${fullOgImage}"]`,
        );
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const siteUrl = env.VITE_SITE_URL || (env.VERCEL_URL ? `https://${env.VERCEL_URL}` : '');

  return {
    plugins: [seoCanonicalPlugin(siteUrl)],
    server: {
      port: 3000,
      host: '0.0.0.0',
      allowedHosts: true,
      hmr: false,
    },
    preview: {
      port: 3000,
      host: '0.0.0.0',
      allowedHosts: true,
    },
  };
});
