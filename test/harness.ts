// Runs learner code on the same PHP 8.4 build (php-wasm, Node flavour) and php.ini as the worker,
// so tests see real PHP errors.
import { PhpNode } from 'php-wasm/PhpNode.mjs';
import { runOn, INI, type PhpLike, type RunResult } from '../src/php-core';
import type { Level } from '../src/levels';

export const newPhp = (): PhpLike => new PhpNode({ ini: INI }) as unknown as PhpLike;

export async function runLevel(level: Level, code: string, stage: 'break' | 'fix'): Promise<RunResult> {
  const st = stage === 'break' ? level.breakIt : level.fixIt;
  return runOn(newPhp, code, { check: st.check });
}

export const runPhp = (code: string, check?: string) => runOn(newPhp, code, { check });
