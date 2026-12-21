# Architecture

## Files

- `src/php-core.ts`: `runOn(make, code, {check})`. Runs learner code on a fresh PHP 8.4 runtime (php-wasm) with a locked-down `php.ini` (`INI`): errors are printed as plain text wrapped in markers (`error_prepend_string` / `error_append_string`), so the core can split the raw output into console lines, warnings (PHP keeps going) and the first fatal/parse error, with line numbers. The level's check expression is appended after the learner code as `echo json_encode((check))` behind a marker, so it sees the learner's variables; errors past the learner's last line are check errors, not learner errors. If the appended check hides a parse error, the code is run again without it. Shared by worker and tests (tests use the Node build of the same PHP).
- `src/exec-worker.ts`: built separately (`vite.worker.config.ts`) to `dist/exec-worker.js` (~540 kB). Compiles `/php.wasm` once (`WebAssembly.compileStreaming`) and instantiates a fresh runtime per run (~100 ms), so no state leaks between runs. The build copies the PHP 8.4 wasm to a fixed `/php.wasm` (12.9 MB, cached for a week) and patches the Emscripten glue so it does not touch `document`/`window` in a worker.
- `src/runner.ts`: one warm worker, 5 s timeout. Endless loops cannot be interrupted inside wasm, so the page terminates the worker and starts a fresh one.
- `src/levels.ts`: the 13 levels (echo, ;, $variables, joining with `.`, if/else, arrays, keys, foreach, functions, types with strict_types, null with `?->`/`??`, classes with private, and a final inventory with readonly + match). `src/errors.ts`: real PHP error -> friendly text.
- `src/progress.ts`, `src/theme.*`, `public/theme-boot.js`, `src/main.ts`: same as the other Kodeboom courses.

## Security model

| Layer | What it does |
| --- | --- |
| Interpreter | PHP runs inside WebAssembly with an in-memory file system; it cannot reach the page, the disk or the network. |
| php.ini | `disable_functions` removes shell (exec, system, proc_open...), sockets/curl, file reads/writes, `ini_set`, and the php-wasm JS bridge: the `vrzno_*` functions and the `Vrzno` class (`disable_classes`, so `new Vrzno()` gives an empty, inert object). `allow_url_fopen=0`, `allow_url_include=0`. |
| Worker | No DOM, cookies or page storage. Worker CSP: `script-src 'self' 'wasm-unsafe-eval'` (needed to compile wasm, no JS eval), `connect-src 'self'` (only to fetch `/php.wasm`). |
| Page CSP | `default-src 'none'`, no `unsafe-*`, `frame-ancestors 'none'`. |
| Limits | 400 output lines, 20k chars of code, 5 s worker timeout. php-wasm has no Zend memory manager, so `memory_limit` is not enforced; a runaway allocation ends in a wasm out-of-memory crash, caught and shown as a friendly error, or in the timeout. |

`test/headers.test.ts` fails CI if either CSP loosens; `test/errors.test.ts` checks the disabled functions and the `Vrzno` bridge really are gone.

## Pre-release security review

Reviewed on 2026-12-21 by DeepSeek (a different AI from the one that wrote the code), 12 points. Fixed: `Vrzno` class reachable (now disabled, with a test), GitHub Actions pinned to commit SHAs, `bun audit` fails on moderate advisories. Checked and fine: lockfile already on vite 7.3.8 and vitest 4.1.12; `php://filter` includes fail (no file functions, empty in-memory FS). Kept on purpose: `display_errors=1`, because showing the learner's own PHP errors is the whole point of the course; they only contain the learner's code and run in their own browser. No secrets, uploads, backend, CORS or rate-limit surface.

## UI languages (i18n)

The UI speaks es, en, pt (Brazil), fr, de and it. Spanish is the source text.

- `src/i18n.ts` picks the language: `?lang=xx` in the URL, then the saved choice (`localStorage["kodeboom:lang"]`), then the browser language, then English. It is copied as-is into every course site.
- `public/theme-boot.js` sets `<html lang>` before first paint and hides the page for at most 1.5 s while the text is swapped, so there is no flash of Spanish.
- `src/locales/<id>.ts` holds one pack per language. Tests check that every pack has every key and the same `{placeholders}` as Spanish.
- Links between sites carry `?lang=`, so the choice follows the learner from the hub to a course.
- SEO: Spanish is the canonical URL; other languages are `?lang=xx`. `hreflang` alternates (plus `x-default`) are in the HTML, and `applyMeta` sets title, description, `og:locale` and canonical per language.
### Courses

Level text lives in the language packs. Identifiers and strings inside code are written in Spanish and translated with a per-language map (`tok()`); Lua keywords never change. A test runs every level solution through every language.

## Tests

`test/levels.test.ts` proves every break step breaks the expected way, every reference fix passes and a wrong one doesn't, in every language. `test/errors.test.ts` maps real Lua messages to friendly kinds and covers the sandbox (locked libs, fresh state, checks see locals, line numbers, output cap).
