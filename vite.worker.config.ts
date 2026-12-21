import { defineConfig, type Plugin } from 'vite';
import { copyFileSync, readFileSync } from 'node:fs';

// The PHP sandbox worker is built on its own, to a fixed path (/exec-worker.js), so it gets its own CSP.
// The 12 MB PHP 8.4 wasm is copied to a fixed /php.wasm (cached hard, see public/_headers) instead of a hashed asset.
const phpWasm = (): Plugin => ({
  name: 'php-wasm-fixed',
  enforce: 'pre',
  // Point the glue at /php.wasm so Vite does not inline 12 MB of base64 into the worker.
  transform(code, id) {
    if (!id.includes('php-wasm/php8.4-web.mjs')) return null;
    return code
      // Emscripten's web glue lists `document`/`window` as HTML targets at load time; a worker has neither.
      .replace('specialHTMLTargets=[0,document,window]', 'specialHTMLTargets=[0,typeof document!="undefined"?document:0,typeof window!="undefined"?window:0]')
      .replace(/new URL\("[0-9a-f]{40}\.wasm",\s*import\.meta\.url\)/g, 'new URL("/php.wasm", self.location.href)');
  },
  generateBundle(_o, bundle) {
    for (const k of Object.keys(bundle)) if (k.endsWith('.wasm')) delete bundle[k];
  },
  closeBundle() {
    const glue = readFileSync('node_modules/php-wasm/php8.4-web.mjs', 'utf8');
    const name = glue.match(/"([0-9a-f]{40}\.wasm)"/)?.[1];
    if (!name) throw new Error('php 8.4 wasm not found');
    copyFileSync(`node_modules/php-wasm/${name}`, 'dist/php.wasm');
  },
});

export default defineConfig({
  publicDir: false,
  plugins: [phpWasm()],
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: false,
    assetsInlineLimit: 0,
    lib: { entry: 'src/exec-worker.ts', formats: ['es'], fileName: () => 'exec-worker.js' },
    rollupOptions: { external: [/^node:/], output: { inlineDynamicImports: true } },
  },
});
