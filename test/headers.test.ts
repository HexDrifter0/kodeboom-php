import { describe, expect, it } from 'vitest';
import h from '../public/_headers?raw';

const blocks = h.split(/\n(?=\/)/);
const main = blocks.find((b) => b.startsWith('/*'))!;
const worker = blocks.find((b) => b.startsWith('/exec-worker.js'))!;

describe('_headers', () => {
  it('main CSP is strict, no unsafe', () => {
    const csp = main.match(/Content-Security-Policy: (.+)/)![1];
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("worker-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain('unsafe');
  });
  it('the sandbox worker can only compile wasm and fetch its own files: no eval, no outside network', () => {
    expect(worker).toContain('! Content-Security-Policy');
    const csp = worker.match(/^  Content-Security-Policy: (.+)/m)![1];
    expect(csp.replace("'wasm-unsafe-eval'", '')).not.toContain('unsafe');
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("default-src 'none'");
  });
  it('php.wasm is cached and served as wasm', () => {
    const b = blocks.find((x) => x.startsWith('/php.wasm'))!;
    expect(b).toContain('application/wasm');
    expect(b).toContain('max-age=');
  });
  it('core security headers', () => {
    for (const k of ['Strict-Transport-Security', 'X-Content-Type-Options', 'Referrer-Policy', 'Permissions-Policy', 'X-Frame-Options']) expect(main).toContain(k);
  });
});
