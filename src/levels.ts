// The PHP course. Each level: working code -> break it on purpose -> fix it / build something.
import type { RunResult } from './php-core';
import { friendly } from './errors';

export interface Stage {
  goal: string;
  check?: string; // PHP expression evaluated after the learner's code, same variables; lands in result.check (via json)
  pass: (r: RunResult, code: string) => boolean;
  win: string;
  nudge?: (r: RunResult, code: string) => Nudge;
  nudges?: string[]; // hint texts (Spanish source; translated in locales/)
}
export type Nudge = { i: number; v?: Record<string, string | number> } | null;
const N = (i: number, v?: Record<string, string | number>): Nudge => ({ i, v });

// ---- code words per language (see the JS course for the idea) ----
// tok() translates Spanish words in code, inputs and expected outputs with the
// current language's map. Checks use the same map, so levels stay solvable.
let CODE: Record<string, string> = {};
let CODE_RE: RegExp | null = null;
export function setCodeMap(map: Record<string, string>): void {
  CODE = map;
  const keys = Object.keys(map).sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  CODE_RE = keys.length ? new RegExp(`(?<![\\p{L}\\p{N}_])(?:${keys.join('|')})(?![\\p{L}\\p{N}_])`, 'gu') : null;
}
export const tok = (s: string): string => (CODE_RE ? s.replace(CODE_RE, (m) => CODE[m] ?? m) : s);

export interface Level {
  id: string;
  n: number;
  title: string;
  tag: string;
  learn: string[];
  starter: string;
  breakIt: Stage;
  fixIt: Stage;
  final?: boolean;
}

const kind = (r: RunResult) => (r.error ? friendly(r.error).kind : null);
const ok = (r: RunResult) => !r.error;
const outs = (r: RunResult) => r.logs.filter((l) => l.level === 'log').map((l) => l.text.trim());
const has = (r: RunResult, t: string) => outs(r).includes(t);
const last = (r: RunResult) => outs(r).at(-1);
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const noComments = (c: string) => c.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(?:\/\/|#(?!\[)).*$/gm, '');

const L = (o: Omit<Level, 'n'>) => o;

export const LEVELS: Level[] = [
  L({
    id: 'echo', title: 'Habla, máquina', tag: 'echo',
    learn: ['Todo archivo PHP empieza con `<?php`. Y `echo` saca cosas por la consola de abajo.', 'Los textos van entre comillas: `"hola"`. Las que abres, las cierras. Y cada instrucción acaba en `;`.'],
    starter: '<?php\necho "Hola, mundo\\n";\n',
    breakIt: {
      goal: 'Rómpelo: borra las comillas del final de "Hola, mundo\\n" y dale a Ejecutar.',
      pass: (r) => kind(r) === 'unclosed-string',
      win: '¡Primer crash! Así se queja PHP de unas comillas abiertas.',
    },
    fixIt: {
      goal: 'Arréglalo y haz que la consola diga exactamente: Hola, Kodeboom',
      pass: (r) => ok(r) && has(r, tok('Hola, Kodeboom')),
      win: 'Tu primer programa en PHP. El mismo idioma que mueve WordPress y media web.',
      nudge: (r) => (ok(r) ? N(0) : null),
      nudges: ['Casi. Tiene que salir justo: Hola, Kodeboom'],
    },
  }),
  L({
    id: 'puntoycoma', title: 'El punto y coma', tag: ';',
    learn: ['En PHP cada instrucción acaba en `;`. Es el punto final de la frase.', 'Si falta, PHP se queja en la línea SIGUIENTE, porque no sabe dónde acaba la anterior.'],
    starter: '<?php\necho "Nivel 1\\n";\necho "Nivel 2\\n";\n',
    breakIt: {
      goal: 'Rómpelo: borra el ; del final de la línea 2.',
      pass: (r) => kind(r) === 'missing-semicolon',
      win: 'Fíjate: el error dice línea 3, pero lo que falta está en la 2. Truco de PHP que hay que conocer.',
    },
    fixIt: {
      goal: 'Arréglalo y añade una tercera línea, para que salga Nivel 1, Nivel 2 y Nivel 3 (una por línea).',
      pass: (r) => ok(r) && same(outs(r), [tok('Nivel 1'), tok('Nivel 2'), tok('Nivel 3')]),
      win: 'Tres frases, tres puntos y coma. Ya hablas PHP.',
      nudge: (r) => (ok(r) ? N(0, { got: outs(r).join(' / ') }) : null),
      nudges: ['Ha salido: {got}. Tienen que ser tres líneas: Nivel 1, Nivel 2, Nivel 3. Cada echo acaba en \\n";'],
    },
  }),
  L({
    id: 'variables', title: 'Cajas con dólar', tag: '$variable',
    learn: ['Las variables en PHP llevan `$` delante: `$vidas = 3;`', 'PHP distingue mayúsculas: `$vidas` y `$Vidas` son cajas distintas. Si usas una que no existe, PHP avisa con un Warning.'],
    starter: '<?php\n$vidas = 3;\n$danio = 1;\n$vidas = $vidas - $danio;\necho "Vidas: $vidas\\n";\n',
    breakIt: {
      goal: 'Rómpelo: en la línea 4, escribe $Vidas (con V mayúscula) después del =.',
      pass: (r) => kind(r) === 'undefined-var',
      win: 'Un Warning: PHP avisa pero sigue, y la caja que no existe vale null. Peligroso, ¿eh?',
    },
    fixIt: {
      goal: 'Arréglalo y haz que el jugador acabe con 7 vidas: empieza con 10 y recibe 3 de daño.',
      check: '$vidas',
      pass: (r) => ok(r) && r.check === 7,
      win: 'Cajas dominadas. Y con el nombre dentro de las comillas dobles, PHP lo rellena solo.',
      nudge: (r) => (ok(r) ? N(0, { v: String(r.check) }) : null),
      nudges: ['Ahora $vidas vale {v}. Tiene que acabar en 7 (10 - 3).'],
    },
  }),
  L({
    id: 'textos', title: 'Pegar textos', tag: '.',
    learn: ['Para pegar textos en PHP se usa el punto `.`, no el `+`.', '`"Hola, " . $nombre` junta los dos. Con comillas dobles también vale: `"Hola, $nombre"`.'],
    starter: '<?php\n$nombre = "Boomy";\n$saludo = "Hola, " . $nombre;\necho $saludo . "\\n";\n',
    breakIt: {
      goal: 'Rómpelo: en la línea 3, cambia el . por un + (como en otros lenguajes).',
      pass: (r) => kind(r) === 'operand-types',
      win: 'PHP no es JavaScript: el + es solo para números.',
    },
    fixIt: {
      goal: 'Arréglalo y haz que salga: Boomy tiene 3 vidas (usa una variable $vidas = 3).',
      check: '$vidas ?? null',
      pass: (r) => ok(r) && r.check === 3 && has(r, tok('Boomy tiene 3 vidas')),
      win: 'Textos pegados como un profesional.',
      nudge: (r) => (!ok(r) ? null : r.check !== 3 ? N(0) : N(1)),
      nudges: ['Crea la variable: $vidas = 3;', 'Tiene que salir justo: Boomy tiene 3 vidas (cuidado con los espacios).'],
    },
  }),
  L({
    id: 'condicionales', title: 'Decisiones', tag: 'if / else',
    learn: ['`if ($vidas == 0) { ... } else { ... }`. La condición va entre paréntesis y el bloque entre llaves.', 'Cada `{` necesita su `}`. Para más casos: `elseif`.'],
    starter: '<?php\n$vidas = 0;\nif ($vidas == 0) {\n  echo "Game over\\n";\n} else {\n  echo "Sigue jugando\\n";\n}\n',
    breakIt: {
      goal: 'Rómpelo: borra la } de la última línea.',
      pass: (r) => kind(r) === 'unclosed-brace',
      win: 'La llave olvidada. PHP llega al final del archivo y no encuentra dónde cerrar.',
    },
    fixIt: {
      goal: 'Arréglalo y añade un caso: si $vidas es 1, que diga Última vida. Prueba con $vidas = 1.',
      check: '$vidas',
      pass: (r, c) => ok(r) && r.check === 1 && has(r, tok('Última vida')) && /elseif|else\s+if/.test(noComments(c)),
      win: 'if, elseif, else. Ya decides.',
      nudge: (r, c) => (!ok(r) ? null : !/elseif|else\s+if/.test(noComments(c)) ? N(0) : N(1)),
      nudges: ['Usa } elseif ($vidas == 1) { entre el if y el else.', 'Pon $vidas = 1; y haz que salga justo: Última vida'],
    },
  }),
  L({
    id: 'arrays', title: 'Listas', tag: '[ ]',
    learn: ['`$mochila = ["espada", "escudo", "poción"];` guarda varias cosas en orden.', 'Se cuenta desde 0: `$mochila[0]` es la primera. `count($mochila)` dice cuántas hay y `$mochila[] = "arco";` añade al final.'],
    starter: '<?php\n$mochila = ["espada", "escudo", "poción"];\necho $mochila[0] . "\\n";\necho count($mochila) . "\\n";\n',
    breakIt: {
      goal: 'Rómpelo: en la línea 3, pide $mochila[3] en vez de $mochila[0].',
      pass: (r) => kind(r) === 'undefined-key',
      win: 'Tres cosas, posiciones 0, 1 y 2. La 3 no existe. El clásico.',
    },
    fixIt: {
      goal: 'Arréglalo: añade "arco" al final de la mochila y haz que se imprima el último objeto (usa count).',
      check: '$mochila',
      pass: (r, c) => ok(r) && same(r.check, [tok('espada'), tok('escudo'), tok('poción'), tok('arco')]) && last(r) === tok('arco') && /count\s*\(/.test(noComments(c)),
      win: 'Listas listas. $mochila[count($mochila) - 1] es el último, siempre.',
      nudge: (r, c) => (!ok(r) ? null : !same(r.check, [tok('espada'), tok('escudo'), tok('poción'), tok('arco')]) ? N(0) : !/count\s*\(/.test(noComments(c)) ? N(1) : N(2)),
      nudges: ['Añade el arco con $mochila[] = "arco"; (sin tocar los otros tres).', 'Saca el último con count: $mochila[count($mochila) - 1]', 'Lo último que salga tiene que ser: arco'],
    },
  }),
  L({
    id: 'claves', title: 'Fichas con clave', tag: '"clave" =>',
    learn: ['Un array también puede tener claves: `$jugador = ["nombre" => "Boomy", "nivel" => 3];`', 'Se lee por su clave: `$jugador["nombre"]`. Las claves distinguen mayúsculas.'],
    starter: '<?php\n$jugador = ["nombre" => "Boomy", "nivel" => 3];\necho $jugador["nombre"] . "\\n";\n',
    breakIt: {
      goal: 'Rómpelo: en la línea 3, escribe "Nombre" con N mayúscula.',
      pass: (r) => kind(r) === 'undefined-key',
      win: '"Nombre" y "nombre" son claves distintas. PHP solo avisa, y sigue con null.',
    },
    fixIt: {
      goal: 'Arréglalo: sube el nivel del jugador a 4 y dale un "arma" con valor "espada".',
      check: '$jugador',
      pass: (r) => ok(r) && (r.check as Record<string, unknown>)?.[tok('nivel')] === 4 && (r.check as Record<string, unknown>)?.[tok('arma')] === tok('espada'),
      win: 'Fichas a medida. Así guarda datos media web.',
      nudge: (r) => (!ok(r) ? null : (r.check as Record<string, unknown>)?.[tok('nivel')] !== 4 ? N(0) : N(1)),
      nudges: ['El nivel tiene que ser 4: $jugador["nivel"] = 4;', 'Falta el arma: $jugador["arma"] = "espada";'],
    },
  }),
  L({
    id: 'bucles', title: 'Repetir', tag: 'foreach',
    learn: ['`foreach ($precios as $p) { ... }` recorre la lista, una cosa cada vez.', 'Para contar: `for ($i = 1; $i <= 5; $i++) { ... }`.'],
    starter: '<?php\n$precios = [10, 25, 7];\n$total = 0;\nforeach ($precios as $p) {\n  $total += $p;\n}\necho "Total: $total\\n";\n',
    breakIt: {
      goal: 'Rómpelo: en la línea 4, escribe $precio (sin la s) en el foreach.',
      pass: (r) => kind(r) === 'undefined-var' && (r.warnings ?? []).some((w) => /foreach/.test(w.message)),
      win: 'Doble aviso: la variable no existe y foreach no puede recorrer null. Una letra, dos Warnings.',
    },
    fixIt: {
      goal: 'Arréglalo y, además del total, guarda en $max el precio más alto (sin usar max()).',
      check: '[$total, $max ?? null]',
      pass: (r, c) => ok(r) && same(r.check, [42, 25]) && !/\bmax\s*\(/.test(noComments(c)),
      win: 'Recorrer y quedarte con lo mejor: la mitad de la programación es esto.',
      nudge: (r, c) => (!ok(r) ? null : /\bmax\s*\(/.test(noComments(c)) ? N(0) : N(1, { got: JSON.stringify(r.check) })),
      nudges: ['Sin max(): empieza con $max = 0; y dentro del foreach, if ($p > $max) { $max = $p; }', 'Ahora [$total, $max] vale {got}. Tiene que ser [42,25].'],
    },
  }),
  L({
    id: 'funciones', title: 'Funciones', tag: 'function',
    learn: ['`function curar($vida, $cantidad) { ... }` guarda un trozo de código para usarlo cuando quieras.', '`return` devuelve el resultado. Y hay que pasarle todo lo que pide.'],
    starter: '<?php\nfunction curar($vida, $cantidad) {\n  return $vida + $cantidad;\n}\n\necho curar(50, 20) . "\\n";\n',
    breakIt: {
      goal: 'Rómpelo: en la línea 6, llama a curar(50) con un solo número.',
      pass: (r) => kind(r) === 'too-few-args',
      win: 'En PHP, si le faltan argumentos a tu función, explota. Mejor así que a medias.',
    },
    fixIt: {
      goal: 'Arréglalo y haz que curar no pase nunca de 100 de vida: curar(90, 20) tiene que dar 100.',
      check: '[curar(90, 20), curar(50, 20)]',
      pass: (r) => ok(r) && same(r.check, [100, 70]),
      win: 'Tope de vida puesto. Pista pro: min(100, $vida + $cantidad).',
      nudge: (r) => (ok(r) ? N(0, { got: JSON.stringify(r.check) }) : null),
      nudges: ['curar(90, 20) y curar(50, 20) dan {got}. Tienen que dar [100,70]. Prueba con min().'],
    },
  }),
  L({
    id: 'tipos', title: 'Ponle tipo', tag: 'int, string',
    learn: ['Puedes decir qué tipo pide cada parámetro y qué devuelve: `function doble(int $n): int`.', 'Así PHP para el error en la puerta, en vez de dejar pasar basura.'],
    starter: '<?php\ndeclare(strict_types=1);\n\nfunction doble(int $n): int {\n  return $n * 2;\n}\n\necho doble(21) . "\\n";\n',
    breakIt: {
      goal: 'Rómpelo: en la última línea, llama a doble("21") con comillas.',
      pass: (r) => kind(r) === 'arg-type',
      win: 'Con strict_types, un "21" no es un 21. El tipo ha pillado al colado.',
    },
    fixIt: {
      goal: 'Arréglalo y crea function etiqueta(string $nombre, int $nivel): string que devuelva "Boomy (nivel 5)" para etiqueta("Boomy", 5).',
      check: 'etiqueta("Boomy", 5)',
      pass: (r, c) => ok(r) && r.check === tok('Boomy (nivel 5)') && /function\s+\w+\s*\(\s*string\s+\$\w+\s*,\s*int\s+\$\w+\s*\)\s*:\s*string/.test(noComments(c)),
      win: 'Funciones con tipos: el código se explica solo.',
      nudge: (r, c) => (!ok(r) ? null : !/function\s+\w+\s*\(\s*string/.test(noComments(c)) || !/\)\s*:\s*string/.test(noComments(c)) ? N(0) : N(1, { got: String(r.check) })),
      nudges: ['Ponle los tipos: function etiqueta(string $nombre, int $nivel): string', 'etiqueta("Boomy", 5) devuelve: {got}. Tiene que ser: Boomy (nivel 5)'],
    },
  }),
  L({
    id: 'nulos', title: 'La nada', tag: '?-> ??',
    learn: ['A veces no hay nada: `null`. Leer algo de null da un aviso (o explota si es un método).', '`$x?->nombre` no explota si $x es null, y `??` da un valor por defecto: `$x?->nombre ?? "nada"`.'],
    starter: '<?php\nclass Arma {\n  public function __construct(public string $nombre) {}\n}\n\nfunction buscar(string $que): ?Arma {\n  return $que === "espada" ? new Arma("espada") : null;\n}\n\n$arma = buscar("espada");\necho $arma->nombre . "\\n";\n',
    breakIt: {
      goal: 'Rómpelo: en la línea 10, busca "hacha" en vez de "espada".',
      pass: (r) => kind(r) === 'prop-on-null',
      win: 'buscar() no ha encontrado nada y ha devuelto null. Y de null no se lee nada.',
    },
    fixIt: {
      goal: 'Arréglalo sin quitar el "hacha": usa ?-> y ?? para que salga sin arma.',
      pass: (r, c) => ok(r) && has(r, tok('sin arma')) && /\?->/.test(noComments(c)) && /\?\?/.test(noComments(c)),
      win: 'null domado. ?-> y ?? te van a salvar muchas noches.',
      nudge: (r, c) => (!ok(r) ? null : !/\?->/.test(noComments(c)) || !/\?\?/.test(noComments(c)) ? N(0) : N(1)),
      nudges: ['Usa los dos: echo $arma?->nombre ?? "sin arma";', 'Tiene que salir justo: sin arma'],
    },
  }),
  L({
    id: 'clases', title: 'Clases y objetos', tag: 'class',
    learn: ['Una `class` es un molde. `new Jugador("Boomy")` crea un objeto con ese molde.', 'Los métodos se llaman con flecha: `$j->saludar()`. Dentro, `$this` es el propio objeto. Y lo `private` no se toca desde fuera.'],
    starter: '<?php\nclass Jugador {\n  private int $oro = 50;\n\n  public function __construct(public string $nombre) {}\n\n  public function saludar(): string {\n    return "Soy " . $this->nombre;\n  }\n}\n\n$j = new Jugador("Boomy");\necho $j->saludar() . "\\n";\n',
    breakIt: {
      goal: 'Rómpelo: en la última línea, en vez de saludar, haz echo $j->oro;',
      pass: (r) => kind(r) === 'private-access',
      win: 'private es private. El oro solo lo toca la propia clase.',
    },
    fixIt: {
      goal: 'Arréglalo: añade un método gastar(int $n) que reste oro y otro oro() que lo devuelva. Gasta 20: $j->oro() tiene que dar 30.',
      check: '[$j->oro(), $j->nombre]',
      pass: (r, c) => ok(r) && same(r.check, [30, 'Boomy']) && /private\s+int\s+\$\w+\s*=\s*50\s*;/.test(noComments(c)),
      win: 'Encapsulado: el oro cambia, pero solo por la puerta que tú has puesto.',
      nudge: (r, c) => (!/private\s+int\s+\$\w+\s*=\s*50\s*;/.test(noComments(c)) ? N(0) : ok(r) ? N(1, { got: JSON.stringify(r.check) }) : null),
      nudges: ['No hagas trampa: deja private int $oro = 50;', 'Ahora [$j->oro(), $j->nombre] vale {got}. Tiene que ser [30,"Boomy"]: llama a $j->gastar(20);'],
    },
  }),
  L({
    id: 'proyecto', title: 'Proyecto: tu inventario', tag: 'match + readonly', final: true,
    learn: ['El jefe final: un inventario con objetos de verdad. `readonly` hace que un dato no cambie nunca.', '`match` elige un valor según el caso, y si no hay caso, explota: `match ($r) { "rara" => 2, default => 1 }`.'],
    starter: '<?php\nclass Objeto {\n  public function __construct(\n    public readonly string $nombre,\n    public readonly int $precio,\n    public readonly string $rareza,\n  ) {}\n}\n\nfunction valor(Objeto $o): int {\n  return $o->precio * match ($o->rareza) {\n    "comun" => 1,\n    "rara" => 2,\n  };\n}\n\n$inventario = [\n  new Objeto("espada", 30, "rara"),\n  new Objeto("poción", 5, "comun"),\n];\n\nforeach ($inventario as $o) {\n  echo $o->nombre . ": " . valor($o) . "\\n";\n}\n',
    breakIt: {
      goal: 'Rómpelo: añade al inventario un new Objeto("escudo", 20, "epica").',
      pass: (r) => kind(r) === 'unhandled-match',
      win: 'match no tiene caso para "epica" y no se lo inventa. Mejor un crash que un precio a cero.',
    },
    fixIt: {
      goal: 'Arréglalo: "epica" multiplica por 3. Deja el escudo y crea function total(array $inv): int. total($inventario) tiene que dar 125.',
      check: 'total($inventario)',
      pass: (r, c) => ok(r) && r.check === 125 && /readonly/.test(noComments(c)) && has(r, `${tok('escudo')}: 60`),
      win: '¡Inventario completo! Clases, tipos, readonly, match y arrays en un solo programa. Eso ya es PHP de verdad.',
      nudge: (r, c) => (!/readonly/.test(noComments(c)) ? N(0) : !ok(r) ? null : !has(r, `${tok('escudo')}: 60`) ? N(1) : N(2, { got: String(r.check) })),
      nudges: ['Deja los readonly, que son la gracia.', 'Tiene que salir la línea escudo: 60 (20 × 3).', 'total($inventario) da {got}. Tiene que dar 125 (60 + 5 + 60).'],
    },
  }),
].map((l, i) => ({ ...l, n: i + 1 }));

// ---- translation overlay ----
export interface LevelText {
  title: string;
  tag: string;
  learn: string[];
  breakGoal: string;
  breakWin: string;
  fixGoal: string;
  fixWin: string;
  breakNudges?: string[];
  fixNudges?: string[];
}
export type LevelsPack = Record<string, LevelText>;

export function textOf(l: Level): LevelText {
  return {
    title: l.title, tag: l.tag, learn: l.learn,
    breakGoal: l.breakIt.goal, breakWin: l.breakIt.win, fixGoal: l.fixIt.goal, fixWin: l.fixIt.win,
    ...(l.breakIt.nudges ? { breakNudges: l.breakIt.nudges } : {}),
    ...(l.fixIt.nudges ? { fixNudges: l.fixIt.nudges } : {}),
  };
}

export function localizeLevels(pack: LevelsPack | null, code: Record<string, string>): Level[] {
  setCodeMap(code);
  return LEVELS.map((l) => {
    const t = pack?.[l.id] ?? textOf(l);
    const st = (s: Stage, goal: string, win: string, nudges?: string[]): Stage => ({
      ...s, goal, win, check: s.check && tok(s.check), nudges: nudges ?? s.nudges,
    });
    return {
      ...l, title: t.title, tag: t.tag, learn: t.learn, starter: tok(l.starter),
      breakIt: st(l.breakIt, t.breakGoal, t.breakWin, t.breakNudges),
      fixIt: st(l.fixIt, t.fixGoal, t.fixWin, t.fixNudges),
    };
  });
}

export function nudgeText(st: Stage, n: Nudge): string | null {
  if (!n) return null;
  const s = st.nudges?.[n.i];
  return s ? s.replace(/\{(\w+)\}/g, (m, k: string) => (n.v && k in n.v ? String(n.v[k]) : m)) : null;
}
