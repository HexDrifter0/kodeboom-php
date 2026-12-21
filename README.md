# Kodeboom PHP

**Aprende PHP rompiéndolo.** 12 niveles + un inventario con clases como proyecto final. PHP 8.4 de verdad (el idioma de WordPress y de media web) en tu navegador. Gratis, sin cuentas.

Live: https://kodeboom-php.pages.dev · Roadmap: https://kodeboom.pages.dev

Every level has two steps:

1. **Rómpelo 💥:** you get working code and a challenge to break it in a specific way. The real PHP error (Parse error, Fatal error or Warning) is caught and explained "de colega a colega", with the raw message next to it.
2. **Arréglalo 🔧:** you fix it and hit a goal that is checked automatically (a hidden PHP expression runs after your code and looks at your variables).

Levels: echo, the semicolon, `$variables`, joining texts with `.`, if/elseif/else, arrays, keys, foreach, functions, types with `strict_types`, null with `?->` and `??`, classes with `private`, and the final project **your inventory** (readonly + match).

## How it works

Real PHP 8.4 compiled to WebAssembly ([php-wasm](https://github.com/seanmorris/php-wasm), Apache-2.0) runs in a Web Worker. Every run gets a fresh PHP runtime with a locked-down `php.ini`: no shell, no files, no network. Endless loops are stopped by killing the worker. Nothing is sent to a server. Details in [ARCHITECTURE.md](ARCHITECTURE.md).

## Run it

```bash
bun install
bun run dev
bun run check   # typecheck + tests (real PHP) + build
```

## Languages

Español, English, Português (BR), Français, Deutsch, Italiano. Add `?lang=en` (or pt, fr, de, it) to force one.

## License

MIT for this code. PHP itself is under the PHP License, and php-wasm under Apache-2.0 (or GPL-2.0). Part of Kodeboom by HexDrifter.
