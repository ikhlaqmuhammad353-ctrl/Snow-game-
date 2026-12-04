import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

function inlineSingleFilePlugin(): Plugin {
  return {
    name: 'inline-singlefile-html',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const htmlKey = Object.keys(bundle).find(
        (key) => key.endsWith('.html') && bundle[key].type === 'asset',
      );
      if (!htmlKey) return;
      const htmlAsset = bundle[htmlKey];
      if (htmlAsset.type !== 'asset') return;

      let html =
        typeof htmlAsset.source === 'string'
          ? htmlAsset.source
          : Buffer.from(htmlAsset.source).toString('utf8');

      const consumedKeys: string[] = [];

      // Inline CSS assets into <head>
      for (const [key, item] of Object.entries(bundle)) {
        if (item.type === 'asset' && key.endsWith('.css')) {
          const css =
            typeof item.source === 'string'
              ? item.source
              : Buffer.from(item.source).toString('utf8');
          const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const linkRegex = new RegExp(
            `<link[^>]+href=["'][^"']*${escapedKey}["'][^>]*>`,
            'gi',
          );
          const styleTag = `<style>${css}</style>`;
          if (linkRegex.test(html)) {
            html = html.replace(linkRegex, () => styleTag);
          } else {
            html = html.replace('</head>', () => `${styleTag}\n</head>`);
          }
          consumedKeys.push(key);
        }
      }

      // Remove modulepreload hints that point to bundled chunks
      html = html.replace(/<link[^>]+rel=["']modulepreload["'][^>]*>\s*/gi, '');

      // Inline JS chunks safely (using callback replacer to avoid $-pattern corruption)
      for (const [key, item] of Object.entries(bundle)) {
        if (item.type === 'chunk' && item.fileName.endsWith('.js')) {
          const safeCode = item.code.replace(/<\/script/gi, '<\\/script');
          const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const scriptRegex = new RegExp(
            `<script[^>]+src=["'][^"']*${escapedKey}["'][^>]*>\\s*</script>`,
            'gi',
          );
          const inlineScript = `<script type="module">\n${safeCode}\n</script>`;
          if (scriptRegex.test(html)) {
            html = html.replace(scriptRegex, () => inlineScript);
            consumedKeys.push(key);
          }
        }
      }

      for (const key of consumedKeys) {
        delete bundle[key];
      }
      htmlAsset.source = html;
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      inlineSingleFilePlugin(),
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
        },
      },
      {
        name: 'singlefile-download-endpoint',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            if (req.url === '/cozy-plow-game.html' || req.url?.startsWith('/download-index.html')) {
              const distFile = path.resolve(import.meta.dirname, 'dist/index.html');
              if (fs.existsSync(distFile)) {
                res.setHeader('Content-Type', 'text/html; charset=utf-8');
                if (req.url?.startsWith('/download-index.html')) {
                  res.setHeader('Content-Disposition', 'attachment; filename="index.html"');
                }
                fs.createReadStream(distFile).pipe(res);
                return;
              }
            }
            next();
          });
        },
      },
    ],
    build: {
      cssCodeSplit: false,
      assetsInlineLimit: 100000000,
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
