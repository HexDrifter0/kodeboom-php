// Shared by the worker and the tests: runs learner PHP 8.4 (php-wasm) in a fresh runtime per run,
// and turns PHP's own error output into structured errors.
import type { RawError } from './errors';

export interface LogLine {
  level: 'log' | 'error';
  text: string;
}
export interface RunResult {
  logs: LogLine[];
  /** First fatal/parse error, or the first warning when the script survived. */
  error?: RawError;
  /** Every warning/notice/deprecation, in order. Warnings do not stop PHP. */
  warnings?: RawError[];
  check?: unknown;
  checkError?: string;
}

/** What a php-wasm runtime looks like to us (PhpNode in tests, PhpWeb in the worker). */
export interface PhpLike {
  binary: Promise<unknown>;
  addEventListener(type: 'output' | 'error', cb: (e: { detail: string[] }) => void): void;
  run(code: string): Promise<number>;
}

export const MAX_LINES = 400;
export const MAX_CODE = 20000;
const E0 = '@@KBERR@@';
const E1 = '@@/KBERR@@';
const CHECK = '@@KBCHECK@@';
const SCRIPT = /\s+in php-wasm run script(?: on line |:)(\d+)/;

/**
 * php.ini for the sandbox: no shell, no files outside memory, no JS bridge, no network,
 * plain-text errors wrapped in markers we can find in the output.
 */
export const INI = [
  'display_errors=1',
  'html_errors=0',
  'log_errors=0',
  'error_reporting=E_ALL',
  `error_prepend_string="${E0}"`,
  `error_append_string="${E1}"`,
  'allow_url_fopen=0',
  'allow_url_include=0',
  'disable_classes=Vrzno',
  'memory_limit=64M',
  'disable_functions=exec,shell_exec,system,passthru,proc_open,popen,pcntl_exec,dl,putenv,mail,' +
    'fsockopen,pfsockopen,stream_socket_client,stream_socket_server,curl_init,curl_exec,curl_multi_exec,' +
    'vrzno_eval,vrzno_run,vrzno_timeout,vrzno_new,vrzno_await,vrzno_env,vrzno_import,vrzno_target,vrzno_zval,' +
    'set_time_limit,ini_set,ini_alter,ini_restore,phpinfo,file_put_contents,fopen,unlink,rename,mkdir,rmdir,' +
    'file_get_contents,readfile,file,glob,scandir,opendir',
].join('\n');

const LEVELS: Record<string, RawError['name']> = {
  'Parse error': 'ParseError',
  'Fatal error': 'FatalError',
  Warning: 'Warning',
  Notice: 'Warning',
  Deprecated: 'Deprecated',
};

export function parseError(chunk: string): RawError {
  const t = chunk.trim();
  const m = t.match(/^(Parse error|Fatal error|Warning|Notice|Deprecated):\s*([\s\S]*)$/);
  const name = m ? LEVELS[m[1]] : 'FatalError';
  let message = (m ? m[2] : t).replace(/\nStack trace:[\s\S]*$/, '');
  const lm = message.match(SCRIPT);
  const line = lm ? Number(lm[1]) : undefined;
  message = message
    .replace(/, called in php-wasm run script(?: on line |:)\d+(?: and defined)?/g, '')
    .replace(/ in php-wasm run script(?: on line |:)\d+/g, '')
    .replace(SCRIPT, '')
    .replace(/^Uncaught /, '')
    .trim();
  return { name, message, line };
}

/** Wraps learner code and an optional check expression so the check sees the learner's variables. */
export function buildSource(code: string, check?: string): string {
  let src = code.slice(0, MAX_CODE);
  if (!/^\s*<\?php/.test(src)) src = `<?php\n${src}`;
  if (check) {
    // No "?>" here: it would act as a ";" and hide a missing semicolon at the end of the learner code.
    const reopen = src.lastIndexOf('?>') > src.lastIndexOf('<?php') ? '<?php ' : '';
    src += `\n${reopen}echo "${CHECK}", json_encode((${check}), JSON_PARTIAL_OUTPUT_ON_ERROR | JSON_UNESCAPED_UNICODE);\n`;
  }
  return src;
}

export interface RunOpts {
  check?: string;
  onLog?: (l: LogLine) => void;
}

/** Runs one script on a fresh runtime. Splits raw output into console lines, errors and the check value. */
export async function runOn(make: () => PhpLike, code: string, opts: RunOpts = {}): Promise<RunResult> {
  const r = await runOnce(make(), code, opts);
  // A parse error in the learner's code shows up after the appended check. Run again without it.
  if (opts.check && !r.error && r.check === undefined && r.checkError) {
    const plain = await runOnce(make(), code, { onLog: opts.onLog });
    if (plain.error) return { ...plain, checkError: r.checkError };
  }
  return r;
}

async function runOnce(php: PhpLike, code: string, opts: RunOpts): Promise<RunResult> {
  const res: RunResult = { logs: [] };
  const off = /^\s*<\?php/.test(code) ? 0 : 1; // buildSource adds a <?php line when it is missing
  const codeLines = code.split('\n').length;
  let raw = '';
  php.addEventListener('output', (e) => (raw += e.detail.join('')));
  php.addEventListener('error', (e) => (raw += e.detail.join('')));
  await php.binary;
  let crash = '';
  try {
    await php.run(buildSource(code, opts.check));
  } catch (e) {
    // PHP exits the whole runtime on fatal out-of-memory/stack errors. The message is usually already in the output.
    crash = String((e as Error)?.message ?? e);
  }

  let rest = raw;
  const ci = rest.lastIndexOf(CHECK);
  if (ci >= 0) {
    const json = rest.slice(ci + CHECK.length);
    rest = rest.slice(0, ci);
    try {
      res.check = JSON.parse(json);
    } catch {
      res.checkError = 'check returned bad json';
    }
  }

  const emit = (l: LogLine) => {
    if (res.logs.length < MAX_LINES) {
      res.logs.push(l);
      opts.onLog?.(l);
    } else if (res.logs.length === MAX_LINES) {
      const e: LogLine = { level: 'error', text: '… (too many lines, stopping here)' };
      res.logs.push(e);
      opts.onLog?.(e);
    }
  };
  let text = '';
  const flush = (final: boolean) => {
    const parts = text.split('\n');
    text = final ? '' : (parts.pop() ?? '');
    for (const p of final ? parts.filter((x, i) => x !== '' || i < parts.length - 1) : parts) emit({ level: 'log', text: p });
  };
  const warnings: RawError[] = [];
  let fatal: RawError | undefined;
  const re = new RegExp(`${E0}([\\s\\S]*?)${E1}`, 'g');
  let at = 0;
  for (const m of rest.matchAll(re)) {
    text += rest.slice(at, m.index);
    at = (m.index ?? 0) + m[0].length;
    const e = parseError(m[1]);
    if (e.line) e.line = Math.max(1, e.line - off);
    if (e.line && e.line > codeLines) {
      res.checkError = e.message; // the check itself broke, not the learner's code
      continue;
    }
    flush(false);
    if (text) {
      emit({ level: 'log', text });
      text = '';
    }
    const label = m[1].trim().match(/^[A-Za-z ]+:/)?.[0] ?? 'Error:';
    emit({ level: 'error', text: `${label} ${e.message}${e.line ? ` (línea ${e.line})` : ''}` });
    if (e.name === 'ParseError' || e.name === 'FatalError') fatal ??= e;
    else warnings.push(e);
  }
  text += rest.slice(at);
  flush(true);
  if (text) emit({ level: 'log', text });
  // Strip the leading blank line PHP prints before each error block.
  res.logs = res.logs.filter((l, i, a) => !(l.level === 'log' && l.text === '' && a[i + 1]?.level === 'error'));
  if (warnings.length) res.warnings = warnings;
  if (!fatal && crash && !/exit\(0\)/.test(crash)) {
    fatal = /stack|recursion/i.test(crash) ? { name: 'FatalError', message: 'Maximum call stack size reached' } : { name: 'Crash', message: crash };
    emit({ level: 'error', text: `Fatal error: ${fatal.message}` });
  }
  res.error = fatal ?? warnings[0];
  if (fatal && 'check' in res && res.check === undefined) delete res.check;
  return res;
}
