import { describe, expect, it, afterAll } from 'vitest';
import { LEVELS, localizeLevels, nudgeText, setCodeMap, textOf, tok } from '../src/levels';
import { friendly, ES_ERRORS, RULES } from '../src/errors';
import { PACKS } from '../src/locales';
import { LOCALES } from '../src/i18n';
import { runLevel } from './harness';

const INV = (epica: string, total: string) => `<?php
class Objeto {
  public function __construct(
    public readonly string $nombre,
    public readonly int $precio,
    public readonly string $rareza,
  ) {}
}

function valor(Objeto $o): int {
  return $o->precio * match ($o->rareza) {
    "comun" => 1,
    "rara" => 2,${epica}
  };
}
${total}
$inventario = [
  new Objeto("espada", 30, "rara"),
  new Objeto("poción", 5, "comun"),
  new Objeto("escudo", 20, "epica"),
];

foreach ($inventario as $o) {
  echo $o->nombre . ": " . valor($o) . "\\n";
}
`;
const TOTAL = 'function total(array $inv): int {\n  $t = 0;\n  foreach ($inv as $o) { $t += valor($o); }\n  return $t;\n}\n';
const NULLS = (q: string, out: string) => `<?php\nclass Arma {\n  public function __construct(public string $nombre) {}\n}\n\nfunction buscar(string $que): ?Arma {\n  return $que === "espada" ? new Arma("espada") : null;\n}\n\n$arma = buscar("${q}");\n${out}\n`;
const CLS = (extra: string, tail: string, priv = 'private int $oro = 50;') => `<?php\nclass Jugador {\n  ${priv}\n\n  public function __construct(public string $nombre) {}\n\n  public function saludar(): string {\n    return "Soy " . $this->nombre;\n  }\n${extra}}\n\n$j = new Jugador("Boomy");\n${tail}\n`;

const CASES: Record<string, { broken: string; fixed: string; wrong?: string }> = {
  echo: { broken: '<?php\necho "Hola, mundo\\n;\n', fixed: '<?php\necho "Hola, Kodeboom\\n";\n', wrong: '<?php\necho "Hola Kodeboom\\n";\n' },
  puntoycoma: {
    broken: '<?php\necho "Nivel 1\\n"\necho "Nivel 2\\n";\n',
    fixed: '<?php\necho "Nivel 1\\n";\necho "Nivel 2\\n";\necho "Nivel 3\\n";\n',
    wrong: '<?php\necho "Nivel 1\\n";\necho "Nivel 2\\n";\necho "Nivel 3";\necho "Nivel 4\\n";\n',
  },
  variables: {
    broken: '<?php\n$vidas = 3;\n$danio = 1;\n$vidas = $Vidas - $danio;\necho "Vidas: $vidas\\n";\n',
    fixed: '<?php\n$vidas = 10;\n$danio = 3;\n$vidas = $vidas - $danio;\necho "Vidas: $vidas\\n";\n',
    wrong: '<?php\n$vidas = 10;\n$danio = 1;\n$vidas = $vidas - $danio;\n',
  },
  textos: {
    broken: '<?php\n$nombre = "Boomy";\n$saludo = "Hola, " + $nombre;\necho $saludo . "\\n";\n',
    fixed: '<?php\n$nombre = "Boomy";\n$vidas = 3;\necho $nombre . " tiene " . $vidas . " vidas\\n";\n',
    wrong: '<?php\necho "Boomy tiene 3 vidas\\n";\n',
  },
  condicionales: {
    broken: '<?php\n$vidas = 0;\nif ($vidas == 0) {\n  echo "Game over\\n";\n} else {\n  echo "Sigue jugando\\n";\n',
    fixed: '<?php\n$vidas = 1;\nif ($vidas == 0) {\n  echo "Game over\\n";\n} elseif ($vidas == 1) {\n  echo "Última vida\\n";\n} else {\n  echo "Sigue jugando\\n";\n}\n',
    wrong: '<?php\n$vidas = 1;\nif ($vidas == 0) {\n  echo "Game over\\n";\n} else {\n  echo "Última vida\\n";\n}\n',
  },
  arrays: {
    broken: '<?php\n$mochila = ["espada", "escudo", "poción"];\necho $mochila[3] . "\\n";\necho count($mochila) . "\\n";\n',
    fixed: '<?php\n$mochila = ["espada", "escudo", "poción"];\n$mochila[] = "arco";\necho $mochila[count($mochila) - 1] . "\\n";\n',
    wrong: '<?php\n$mochila = ["espada", "escudo", "poción", "arco"];\necho $mochila[3] . "\\n";\n',
  },
  claves: {
    broken: '<?php\n$jugador = ["nombre" => "Boomy", "nivel" => 3];\necho $jugador["Nombre"] . "\\n";\n',
    fixed: '<?php\n$jugador = ["nombre" => "Boomy", "nivel" => 3];\n$jugador["nivel"] = 4;\n$jugador["arma"] = "espada";\n',
    wrong: '<?php\n$jugador = ["nombre" => "Boomy", "nivel" => 4];\n',
  },
  bucles: {
    broken: '<?php\n$precios = [10, 25, 7];\n$total = 0;\nforeach ($precio as $p) {\n  $total += $p;\n}\necho "Total: $total\\n";\n',
    fixed: '<?php\n$precios = [10, 25, 7];\n$total = 0;\n$max = 0;\nforeach ($precios as $p) {\n  $total += $p;\n  if ($p > $max) { $max = $p; }\n}\necho "Total: $total\\n";\n',
    wrong: '<?php\n$precios = [10, 25, 7];\n$total = 0;\nforeach ($precios as $p) {\n  $total += $p;\n}\n$max = max($precios);\n',
  },
  funciones: {
    broken: '<?php\nfunction curar($vida, $cantidad) {\n  return $vida + $cantidad;\n}\n\necho curar(50) . "\\n";\n',
    fixed: '<?php\nfunction curar($vida, $cantidad) {\n  return min(100, $vida + $cantidad);\n}\n\necho curar(90, 20) . "\\n";\n',
    wrong: '<?php\nfunction curar($vida, $cantidad) {\n  return 100;\n}\n',
  },
  tipos: {
    broken: '<?php\ndeclare(strict_types=1);\n\nfunction doble(int $n): int {\n  return $n * 2;\n}\n\necho doble("21") . "\\n";\n',
    fixed: '<?php\ndeclare(strict_types=1);\n\nfunction etiqueta(string $nombre, int $nivel): string {\n  return "$nombre (nivel $nivel)";\n}\n\necho etiqueta("Boomy", 5) . "\\n";\n',
    wrong: '<?php\nfunction etiqueta($nombre, $nivel) {\n  return "$nombre (nivel $nivel)";\n}\n',
  },
  nulos: {
    broken: NULLS('hacha', 'echo $arma->nombre . "\\n";'),
    fixed: NULLS('hacha', 'echo ($arma?->nombre ?? "sin arma") . "\\n";'),
    wrong: NULLS('hacha', 'echo "sin arma\\n";'),
  },
  clases: {
    broken: CLS('', 'echo $j->oro;'),
    fixed: CLS('\n  public function gastar(int $n): void {\n    $this->oro -= $n;\n  }\n\n  public function oro(): int {\n    return $this->oro;\n  }\n', '$j->gastar(20);\necho $j->oro() . "\\n";'),
    wrong: CLS('\n  public function oro(): int {\n    return $this->oro;\n  }\n', 'echo $j->oro() . "\\n";', 'private int $oro = 30;'),
  },
  proyecto: {
    broken: INV('', ''),
    fixed: INV('\n    "epica" => 3,', TOTAL),
    wrong: INV('\n    "epica" => 3,', 'function total(array $inv): int {\n  return 120;\n}\n'),
  },
};

describe('every level', () => {
  it('has a case and unique ids, 13 levels, last is final', () => {
    expect(LEVELS.length).toBe(13);
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(13);
    expect(LEVELS.at(-1)!.final).toBe(true);
    LEVELS.forEach((l, i) => expect(l.n).toBe(i + 1));
    for (const l of LEVELS) expect(CASES[l.id], l.id).toBeDefined();
  });

  for (const l of LEVELS) {
    describe(l.id, () => {
      it('starter runs clean and does not already pass the break stage', async () => {
        const r = await runLevel(l, l.starter, 'break');
        expect(r.error, JSON.stringify(r.error)).toBeUndefined();
        if (!l.final) expect(l.breakIt.pass(r, l.starter)).toBe(false);
      });
      it('starter does not already pass the fix stage', async () => {
        const r = await runLevel(l, l.starter, 'fix');
        expect(l.fixIt.pass(r, l.starter)).toBe(false);
      });
      {
        it('the break edit breaks it the expected way', async () => {
          const c = CASES[l.id].broken;
          const r = await runLevel(l, c, 'break');
          expect(r.error, 'should error').toBeDefined();
          expect(l.breakIt.pass(r, c), friendly(r.error!).kind + ' ' + r.error!.message).toBe(true);
          expect(friendly(r.error!).kind).not.toBe('unknown');
        });
      }
      it('a correct fix passes', async () => {
        const c = CASES[l.id].fixed;
        const r = await runLevel(l, c, 'fix');
        expect(r.error, JSON.stringify(r.error)).toBeUndefined();
        expect(l.fixIt.pass(r, c), JSON.stringify(r)).toBe(true);
      });
      if (CASES[l.id].wrong) {
        it('a wrong/hardcoded fix does not pass, and gets a nudge', async () => {
          const c = CASES[l.id].wrong!;
          const r = await runLevel(l, c, 'fix');
          expect(l.fixIt.pass(r, c), JSON.stringify(r)).toBe(false);
          if (!r.error && l.fixIt.nudge) expect(nudgeText(l.fixIt, l.fixIt.nudge(r, c))).toBeTruthy();
        });
      }
    });
  }

});

// Every UI language: same keys as Spanish, same {placeholders}, and every level still
// solvable once its code words are translated (solutions go through the same map).
const ph = (x: string) => (x.match(/\{\w+\}/g) ?? []).sort().join();
for (const { id } of LOCALES) {
  describe(`locale ${id}`, () => {
    const pk = PACKS[id];
    it('has every UI key with the same placeholders', () => {
      const es = PACKS.es.ui as Record<string, unknown>;
      const ui = pk.ui as Record<string, unknown>;
      for (const [k, v] of Object.entries(es)) {
        expect(ui[k], `${id}.ui.${k}`).toBeTruthy();
        if (typeof v === 'string') expect(ph(ui[k] as string), `${id}.ui.${k}`).toBe(ph(v));
      }
    });
    it('has every error text with the same placeholders', () => {
      for (const kind of [...RULES.map((r) => r.kind), 'unknown']) {
        for (const [k, v] of Object.entries(ES_ERRORS[kind])) {
          expect(pk.errors[kind]?.[k], `${id}.errors.${kind}.${k}`).toBeTruthy();
          expect(ph(pk.errors[kind][k]), `${id}.errors.${kind}.${k}`).toBe(ph(v));
        }
      }
    });
    it('has text for every level, nudges included', () => {
      if (!pk.levels) return;
      for (const l of LEVELS) {
        const es = textOf(l);
        const t = pk.levels[l.id];
        expect(t, `${id} ${l.id}`).toBeTruthy();
        expect(t.learn.length, `${id} ${l.id} learn`).toBe(es.learn.length);
        for (const k of ['breakNudges', 'fixNudges'] as const) {
          expect(t[k]?.length ?? 0, `${id} ${l.id} ${k}`).toBe(es[k]?.length ?? 0);
          es[k]?.forEach((n, i) => expect(ph(t[k]![i]), `${id} ${l.id} ${k}[${i}]`).toBe(ph(n)));
        }
        for (const k of ['title', 'tag', 'breakGoal', 'breakWin', 'fixGoal', 'fixWin'] as const) expect(t[k], `${id} ${l.id} ${k}`).toBeTruthy();
      }
    });
    if (id === 'es') return;
    for (const l0 of LEVELS) {
      it(`${l0.id}: starter runs, solutions pass in ${id}`, async () => {
        const l = localizeLevels(pk.levels, pk.code).find((x) => x.id === l0.id)!;
        const r0 = await runLevel(l, l.starter, 'break');
        expect(r0.error, `${id} ${l.id} starter ${JSON.stringify(r0.error)}`).toBeUndefined();
        if (!l.final) expect(l.breakIt.pass(r0, l.starter)).toBe(false);
        const { broken, fixed, wrong } = CASES[l.id];
        if (broken) {
          const r = await runLevel(l, tok(broken), 'break');
          expect(l.breakIt.pass(r, tok(broken)), `${id} ${l.id} brk ${JSON.stringify(r)}`).toBe(true);
        }
        const rf = await runLevel(l, tok(fixed), 'fix');
        expect(l.fixIt.pass(rf, tok(fixed)), `${id} ${l.id} fix ${JSON.stringify(rf)}`).toBe(true);
        if (wrong) {
          const rw = await runLevel(l, tok(wrong), 'fix');
          expect(l.fixIt.pass(rw, tok(wrong)), `${id} ${l.id} wrong`).toBe(false);
        }
      }, 60_000);
    }
    afterAll(() => setCodeMap({}));
  });
}
