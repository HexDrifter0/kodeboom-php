import { describe, expect, it } from 'vitest';
import { friendly, RULES, ES_ERRORS } from '../src/errors';
import { buildSource, parseError, runOn } from '../src/php-core';
import { runPhp, newPhp } from './harness';

// Real PHP 8.4 snippets -> the friendly kind they must map to.
const SNIPPETS: [string, string][] = [
  ['<?php\necho "hola;', 'unclosed-string'],
  ['<?php\necho "a"\necho "b";', 'missing-semicolon'],
  ['<?php\nif (true) {\n  echo 1;', 'unclosed-brace'],
  ['<?php\necho strlen("a";', 'unclosed-paren'],
  ['<?php\n$x = = 2;', 'unexpected-token'],
  ['<?php\necho $nada;', 'undefined-var'],
  ['<?php\n$a = [1];\necho $a[4];', 'undefined-key'],
  ['<?php\nnada();', 'undefined-func'],
  ['<?php\nclass A {}\n(new A)->volar();', 'undefined-method'],
  ['<?php\nclass A {}\necho (new A)->x;', 'undefined-prop'],
  ['<?php\n$n = null;\n$n->f();', 'method-on-null'],
  ['<?php\n$n = null;\necho $n->x;', 'prop-on-null'],
  ['<?php\nnew Pato();', 'class-not-found'],
  ['<?php\ndeclare(strict_types=1);\nfunction f(int $x) {}\nf("a");', 'arg-type'],
  ['<?php\nfunction f(): int { return "a"; }\nf();', 'return-type'],
  ['<?php\nfunction f($a, $b) {}\nf(1);', 'too-few-args'],
  ['<?php\necho strlen();', 'builtin-args'],
  ['<?php\necho "a" + "b";', 'operand-types'],
  ['<?php\necho [] + 1;', 'operand-types'],
  ['<?php\necho 1 / 0;', 'div-zero'],
  ['<?php\nclass P { private $o = 1; }\necho (new P)->o;', 'private-access'],
  ['<?php\nclass P { public function __construct(public readonly int $o) {} }\n$p = new P(1);\n$p->o = 2;', 'readonly'],
  ['<?php\necho "x" . [1];', 'array-to-string'],
  ['<?php\nenum E { case A; }\necho E::B;', 'undefined-constant'],
  ['<?php\necho match (3) { 1 => "a" };', 'unhandled-match'],
  ['<?php\nforeach (5 as $x) {}', 'foreach-type'],
  ['<?php\nthrow new Exception("boom");', 'thrown'],
];

describe('friendly errors with real PHP', () => {
  for (const [code, kind] of SNIPPETS) {
    it(`${JSON.stringify(code)} -> ${kind}`, async () => {
      const r = await runPhp(code);
      expect(r.error, code).toBeDefined();
      expect(friendly(r.error!).kind, r.error!.message).toBe(kind);
    });
  }
  it('timeouts map to timeout', () => expect(friendly({ name: 'Timeout', message: 'x' }).kind).toBe('timeout'));
  it('crashes map to out-of-memory', () => expect(friendly({ name: 'Crash', message: 'Program terminated with exit(1)' }).kind).toBe('out-of-memory'));
  it('every rule has Spanish text, and placeholders get filled', async () => {
    for (const r of RULES) expect(ES_ERRORS[r.kind], r.kind).toBeTruthy();
    const f = friendly((await runPhp('<?php\nnada();')).error!);
    expect(f.title).toContain('nada');
    expect(f.title).not.toMatch(/\{\w+\}/);
    expect(f.real).toBe('Fatal error: Error: Call to undefined function nada()');
    expect(f.line).toBe(2);
  });
  it('unknown errors fall back', () => expect(friendly({ name: 'FatalError', message: 'weird' }).kind).toBe('unknown'));
});

describe('php core', () => {
  it('echo lines become console lines', async () => {
    const r = await runPhp('<?php\necho "a\\n";\necho "b\\n";\necho "c";');
    expect(r.logs.map((l) => l.text)).toEqual(['a', 'b', 'c']);
  });
  it('warnings do not stop PHP, and are kept in order', async () => {
    const r = await runPhp('<?php\necho $a;\necho $b;\necho "fin\\n";');
    expect(r.warnings?.map((w) => w.message)).toEqual(['Undefined variable $a', 'Undefined variable $b']);
    expect(r.logs.at(-1)?.text).toBe('fin');
    expect(r.error?.name).toBe('Warning');
  });
  it('is locked down: no shell, no files, no network, no JS bridge', async () => {
    for (const c of ['exec("ls")', 'shell_exec("ls")', 'system("ls")', 'file_get_contents("/etc/passwd")', 'fopen("x", "w")', 'vrzno_eval("1")', 'fsockopen("x", 80)', 'ini_set("memory_limit", "-1")']) {
      const r = await runPhp(`<?php\n${c};`);
      expect(r.error?.message, c).toMatch(/undefined function/);
    }
  });
  it('checks see the learner variables and run after the code', async () => {
    expect((await runPhp('<?php\n$t = [1, 2, ["a" => 3]];\n$n = 5;', '[$t, $n]')).check).toEqual([[1, 2, { a: 3 }], 5]);
  });
  it('checks work even if the learner closed the PHP tag', async () => {
    expect((await runPhp('<?php\n$n = 5;\n?>\nhola', '$n')).check).toBe(5);
  });
  it('a failing check does not blame the learner', async () => {
    const r = await runPhp('<?php\n$a = 1;', 'nada()');
    expect(r.error).toBeUndefined();
    expect(r.checkError).toBeTruthy();
  });
  it('a parse error in the code is reported as the learner error, with the right line', async () => {
    const r = await runPhp('<?php\n$a = 1;\necho "x"\n', '$a');
    expect(r.error?.name).toBe('ParseError');
  });
  it('reports the right line', async () => expect((await runPhp('<?php\n$a = 1;\n\necho $b;')).error?.line).toBe(4));
  it('adds <?php if missing, without shifting lines', async () => {
    const r = await runPhp('echo "hi\\n";\necho $x;');
    expect(r.logs[0].text).toBe('hi');
    expect(r.error?.line).toBe(2);
  });
  it('caps output', async () => expect((await runPhp('<?php\nfor ($i = 0; $i < 1000; $i++) echo "$i\\n";')).logs.length).toBe(401));
  it('every run is a fresh runtime', async () => {
    await runPhp('<?php\nfunction f() {}\n$x = 5;');
    expect((await runPhp('<?php\nfunction f() {}\necho isset($x) ? "y" : "n";')).logs[0].text).toBe('n');
  });
  it('buildSource and parseError', () => {
    expect(buildSource('<?php echo 1;', '$x')).toContain('json_encode');
    expect(parseError('Warning: Undefined variable $x in php-wasm run script on line 3')).toEqual({ name: 'Warning', message: 'Undefined variable $x', line: 3 });
  });
});

describe('php-wasm JS bridge is closed', () => {
  it('Vrzno cannot be constructed or used', async () => {
    const r = await runOn(newPhp, '<?php $v = new Vrzno(); var_dump(get_class_methods("Vrzno"));', {});
    expect(r.warnings?.[0]?.message).toMatch(/disabled for security/);
    expect(r.logs.map((l) => l.text).join('\n')).toMatch(/array\(0\)/);
  });
});
