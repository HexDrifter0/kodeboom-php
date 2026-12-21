// PHP sandbox worker: a fresh PHP 8.4 runtime (php-wasm) per run, with the locked-down php.ini from php-core.ts.
// The compiled wasm module is cached, so a fresh runtime costs ~100 ms. The page kills this worker if it hangs.
import { PhpWebBase } from 'php-wasm/PhpWebBase.mjs';
import { runOn, INI, type PhpLike } from './php-core';

const post = (m: unknown) => (self as unknown as Worker).postMessage(m);
const WASM = '/php.wasm';
let module: Promise<WebAssembly.Module> | null = null;
const getModule = () => (module ??= WebAssembly.compileStreaming(fetch(WASM)));

const make = (): PhpLike =>
  new PhpWebBase(import('php-wasm/php8.4-web.mjs'), {
    version: '8.4',
    ini: INI,
    locateFile: (p: string) => (p.endsWith('.wasm') ? WASM : undefined),
    instantiateWasm: (imports: WebAssembly.Imports, done: (i: WebAssembly.Instance, m: WebAssembly.Module) => void) => {
      void getModule().then(async (m) => done(await WebAssembly.instantiate(m, imports), m));
      return {};
    },
  } as never) as unknown as PhpLike;

(async () => {
  try {
    const r = await runOn(make, '<?php echo 1;');
    if (r.logs[0]?.text !== '1') throw new Error('PHP did not start');
    post({ type: 'ready' });
  } catch (e) {
    post({ type: 'boot-error', message: String((e as Error)?.message ?? e) });
  }
})();

self.onmessage = async (ev: MessageEvent) => {
  const m = ev.data as { type: string; code: string; check?: string };
  if (m.type !== 'run') return;
  post({ type: 'start' });
  try {
    const r = await runOn(make, String(m.code), { check: m.check });
    for (const l of r.logs) post({ type: 'log', ...l });
    post({ type: 'done', error: r.error, warnings: r.warnings, check: r.check, checkError: r.checkError });
  } catch (e) {
    post({ type: 'done', error: { name: 'Crash', message: String((e as Error)?.message ?? e) } });
  }
};
