// Page side of the PHP sandbox: a warm Worker, killed if a run hangs (endless loops), then started fresh.
import type { RawError } from './errors';
import type { LogLine, RunResult } from './php-core';
export type { LogLine, RunResult } from './php-core';

export interface RunOpts {
  code: string;
  check?: string;
  timeoutMs?: number;
  onLog?: (l: LogLine) => void;
}

const WORKER_URL = import.meta.env.DEV ? new URL('./exec-worker.ts', import.meta.url) : '/exec-worker.js';

export type RunnerState = 'loading' | 'ready' | 'busy' | 'failed';

export class Runner {
  private worker: Worker | null = null;
  private readyP: Promise<void> | null = null;
  onState: (s: RunnerState) => void = () => {};

  warm(): Promise<void> {
    if (this.readyP) return this.readyP;
    this.onState('loading');
    const w = new Worker(WORKER_URL, { type: 'module', name: 'kodeboom-php' });
    this.worker = w;
    this.readyP = new Promise<void>((resolve, reject) => {
      const onMsg = (ev: MessageEvent) => {
        if (ev.data?.type === 'ready') {
          w.removeEventListener('message', onMsg);
          this.onState('ready');
          resolve();
        } else if (ev.data?.type === 'boot-error') {
          this.kill();
          this.onState('failed');
          reject(new Error(String(ev.data.message)));
        }
      };
      w.addEventListener('message', onMsg);
      w.onerror = (e) => {
        e.preventDefault();
        this.kill();
        this.onState('failed');
        reject(new Error(e.message || 'Could not start PHP'));
      };
    });
    return this.readyP;
  }

  kill(): void {
    this.worker?.terminate();
    this.worker = null;
    this.readyP = null;
  }

  async run(opts: RunOpts): Promise<RunResult> {
    const res: RunResult = { logs: [] };
    try {
      await this.warm();
    } catch (e) {
      res.error = { name: 'Arranque', message: (e as Error).message };
      return res;
    }
    const w = this.worker!;
    this.onState('busy');
    return new Promise((resolve) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const finish = (extra: Partial<RunResult>, killed = false) => {
        clearTimeout(timer);
        w.removeEventListener('message', onMsg);
        Object.assign(res, extra);
        if (killed) {
          this.kill();
          void this.warm().catch(() => {}); // get a fresh PHP ready for the next run
        } else this.onState('ready');
        resolve(res);
      };
      const onMsg = (ev: MessageEvent) => {
        const m = ev.data as { type: string; [k: string]: unknown };
        if (m.type === 'start') {
          timer = setTimeout(
            () => finish({ error: { name: 'Timeout', message: 'Code took too long (infinite loop?)' } }, true),
            opts.timeoutMs ?? 5000,
          );
        } else if (m.type === 'log') {
          const l = { level: m.level as LogLine['level'], text: String(m.text) };
          res.logs.push(l);
          opts.onLog?.(l);
        } else if (m.type === 'done') {
          const extra: Partial<RunResult> = { error: m.error as RawError | undefined };
          if (m.warnings) extra.warnings = m.warnings as RawError[];
          if ('check' in m) extra.check = m.check;
          if (m.checkError) extra.checkError = String(m.checkError);
          finish(extra);
        }
      };
      w.addEventListener('message', onMsg);
      w.postMessage({ type: 'run', code: opts.code, check: opts.check });
    });
  }
}
