// Friendly "colega" error engine for PHP: maps real PHP 8.4 errors to a friendly line + hint.
// The real error is always shown too (small), so people learn to read it.

export interface RawError {
  name: string;
  message: string;
  line?: number;
}

export interface FriendlyError {
  kind: string;
  title: string;
  hint: string;
  real: string;
  line?: number;
}

type M = RegExpMatchArray | null;
interface Rule {
  kind: string;
  test: (e: RawError) => RegExpMatchArray | boolean | null;
  vars?: (m: M, e: RawError) => Record<string, string>;
}

export interface ErrText {
  title: string;
  hint: string;
  [variant: string]: string;
}
export type ErrPack = Record<string, ErrText>;

// Spanish is the source. Other languages come in through setErrorPack().
export const ES_ERRORS: ErrPack = {
  timeout: { title: 'Boom. Tu código se ha quedado dando vueltas para siempre y he tenido que pararlo.', hint: 'Seguramente es un bucle que nunca termina. Mira la condición del while: ¿llega a ser falsa alguna vez? ¿Cambias la variable dentro?' },
  'out-of-memory': { title: 'Tu código se ha comido toda la memoria. PHP ha reventado.', hint: 'Suele ser un bucle que no para de meter cosas en un array, o una función que se llama a sí misma sin fin.' },
  'unclosed-string': { title: 'Te has dejado unas comillas abiertas. Un texto empieza con " y tiene que acabar con ".', hint: 'Busca el texto de esa línea y cierra las comillas. Tienen que ser iguales: " con " o \' con \'.' },
  'missing-semicolon': { title: 'Te falta un punto y coma. En PHP cada instrucción acaba en ;', hint: 'Mira el final de la línea ANTERIOR a la marcada: ahí suele faltar el ;' },
  'unclosed-brace': { title: 'Has abierto una llave { y no la cierras.', hint: 'Cada { necesita su }. Cuenta las del if, el bucle o la función de la línea que dice el error.' },
  'unclosed-paren': { title: 'Has abierto un paréntesis y no lo cierras.', hint: 'Cada ( necesita su ). Mira la línea marcada.' },
  'unexpected-token': { title: 'PHP se ha encontrado algo que no esperaba ahí: {near}.', hint: 'Suele ser algo que sobra o que falta justo antes: un ;, un paréntesis, un $.' },
  'undefined-var': { title: 'Estás usando ${name}, pero esa variable no existe.', hint: 'Mira cómo se escribe, letra a letra. En PHP las mayúsculas cuentan: $vidas no es $Vidas.' },
  'undefined-key': { title: 'Estás pidiendo la posición {key} del array, pero ahí no hay nada.', hint: 'Los arrays de lista empiezan en 0: con 3 cosas, las posiciones son 0, 1 y 2. Y en los de clave, mira que la clave se escriba igual.' },
  'undefined-func': { title: 'Estás llamando a {name}(), pero esa función no existe.', hint: 'Mira cómo se escribe el nombre, letra a letra. Si es tuya, que esté bien declarada con function.' },
  'undefined-method': { title: 'Los objetos {cls} no tienen ningún método {name}().', hint: 'Mira cómo se escribe el método dentro de la clase. O añádelo si de verdad lo necesitas.' },
  'undefined-prop': { title: 'Los objetos {cls} no tienen ninguna propiedad ${name}.', hint: 'Mira cómo se llama en la clase. PHP no se inventa propiedades.' },
  'method-on-null': { title: 'Estás llamando a ->{name}() sobre null. No hay objeto, así que no hay método.', hint: 'Mira por qué esa variable vale null. Si puede ser null, usa ?-> para que no explote.' },
  'prop-on-null': { title: 'Estás leyendo ->{name} de algo que vale null. Es como abrir un cajón que no existe.', hint: 'Si puede ser null, usa ?-> y ?? para dar un valor por defecto: $x?->nombre ?? "nada".' },
  'class-not-found': { title: 'La clase {name} no existe (o no la has escrito igual).', hint: 'Mira mayúsculas y letras. La clase tiene que estar declarada con class {name}.' },
  'arg-type': { title: 'A {fn} le estás dando un {given}, pero ese parámetro (${param}) pide {want}.', hint: 'O cambias lo que le pasas, o cambias el tipo del parámetro. Los tipos están para pillar esto.' },
  'return-type': { title: '{fn} promete devolver {want}, pero devuelve un {given}.', hint: 'Mira el return. Lo que devuelve tiene que cuadrar con el tipo que pusiste después de los dos puntos.' },
  'too-few-args': { title: 'A {fn}() le faltan cosas: le pasas {got} y necesita {need}.', hint: 'Mira cuántos parámetros tiene la función y pásale todos, en orden.' },
  'builtin-args': { title: '{fn}() quiere {need} y le has dado {got}.', hint: 'Mira qué necesita esa función. Sin lo que pide no puede trabajar.' },
  'operand-types': { title: 'No se puede hacer {op} con un {a} y un {b}.', hint: 'Para pegar textos en PHP se usa el punto: "Hola, " . $nombre. El + es solo para números.' },
  'non-numeric': { title: 'Estás haciendo cuentas con un texto que no es un número.', hint: 'Mira qué variable lleva texto. Las cuentas solo van con números.' },
  'div-zero': { title: 'Has dividido entre cero. Ni PHP, ni tu profe de mates.', hint: 'Antes de dividir, comprueba que el divisor no es 0.' },
  'private-access': { title: '${name} es {vis} en {cls}: desde fuera no se toca.', hint: 'Esa es la gracia. Añade un método público que lo devuelva, o léelo desde dentro de la clase.' },
  readonly: { title: '${name} es readonly: se pone una vez, en el constructor, y ya no cambia.', hint: 'Si tiene que cambiar, no la hagas readonly. Si no, crea un objeto nuevo con el valor nuevo.' },
  'array-to-string': { title: 'Estás metiendo un array entero en un texto. PHP solo sabe escribir "Array".', hint: 'Saca un elemento ($lista[0]), cuenta (count) o júntalos con implode(", ", $lista).' },
  'undefined-constant': { title: 'La constante {name} no existe.', hint: 'Mira cómo se escribe. Si es un caso de un enum, que esté declarado con case.' },
  'unhandled-match': { title: 'El match no tiene ningún caso para {val}. Y sin caso, explota.', hint: 'Añade ese caso, o un default => ... para todo lo demás.' },
  'foreach-type': { title: 'foreach solo recorre arrays (u objetos), y le has dado un {type}.', hint: 'Mira qué vale esa variable. Seguramente no es la que creías.' },
  thrown: { title: 'Tu código ha lanzado un error a propósito: {msg}', hint: 'Lo ha lanzado un throw. Para que no pare todo, rodéalo con try { ... } catch (Exception $e) { ... }.' },
  unknown: { title: 'Algo raro ha pasado y ni yo sé muy bien qué. Pasa hasta en las mejores familias.', hint: 'Deshaz lo último que cambiaste y prueba otra vez.' },
};

let TEXT: ErrPack = ES_ERRORS;
export function setErrorPack(p: ErrPack): void {
  TEXT = p;
}
const fillT = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (x, k: string) => v[k] ?? x);
const msg = (re: RegExp) => (e: RawError) => e.message.match(re);
const g1 = (k: string) => (m: M) => ({ [k]: m?.[1] ?? '' });
const parse = (re: RegExp) => (e: RawError) => (e.name === 'ParseError' ? e.message.match(re) : null);

export const RULES: Rule[] = [
  { kind: 'timeout', test: (e) => e.name === 'Timeout' },
  { kind: 'out-of-memory', test: (e) => e.name === 'Crash' || /Allowed memory size|Out of memory|Maximum call stack/.test(e.message) },
  { kind: 'unclosed-string', test: parse(/unexpected end of file, expecting variable|unterminated|Unterminated comment|unexpected end of file, expecting "\$\{"/) },
  { kind: 'unclosed-brace', test: parse(/Unclosed '\{'|unexpected end of file(?!, expecting)|unexpected end of file, expecting "function" or "const"/) },
  { kind: 'unclosed-paren', test: parse(/Unclosed '\('|Unclosed '\['|expecting "\)"$/) },
  { kind: 'missing-semicolon', test: parse(/expecting "[,]?" or ";"|expecting ";"|unexpected identifier "[^"]+", expecting ","/) },
  { kind: 'unexpected-token', test: parse(/unexpected (?:token |identifier |variable )?("?[^",]+"?)/), vars: g1('near') },
  { kind: 'undefined-var', test: msg(/^Undefined variable \$(\w+)/), vars: g1('name') },
  { kind: 'undefined-key', test: msg(/^Undefined array key (.+)$/), vars: g1('key') },
  { kind: 'undefined-func', test: msg(/Call to undefined function ([\w\\]+)\(\)/), vars: g1('name') },
  { kind: 'undefined-method', test: msg(/Call to undefined method (\w+)::(\w+)\(\)/), vars: (m) => ({ cls: m?.[1] ?? '', name: m?.[2] ?? '' }) },
  { kind: 'undefined-prop', test: msg(/Undefined property: (\w+)::\$(\w+)/), vars: (m) => ({ cls: m?.[1] ?? '', name: m?.[2] ?? '' }) },
  { kind: 'method-on-null', test: msg(/Call to a member function (\w+)\(\) on null/), vars: g1('name') },
  { kind: 'prop-on-null', test: msg(/Attempt to (?:read|assign) property "(\w+)" on null/), vars: g1('name') },
  { kind: 'class-not-found', test: msg(/Class "([\w\\]+)" not found/), vars: g1('name') },
  {
    kind: 'arg-type', test: msg(/([\w:]+\(\)): Argument #\d+ \(\$(\w+)\) must be of type (\S+), (\w+) given/),
    vars: (m) => ({ fn: m?.[1] ?? '', param: m?.[2] ?? '', want: m?.[3] ?? '', given: m?.[4] ?? '' }),
  },
  { kind: 'return-type', test: msg(/([\w:]+\(\)): Return value must be of type (\S+), (\w+) returned/), vars: (m) => ({ fn: m?.[1] ?? '', want: m?.[2] ?? '', given: m?.[3] ?? '' }) },
  { kind: 'too-few-args', test: msg(/Too few arguments to function ([\w:]+)\(\), (\d+) passed and (?:exactly|at least) (\d+) expected/), vars: (m) => ({ fn: m?.[1] ?? '', got: m?.[2] ?? '', need: m?.[3] ?? '' }) },
  { kind: 'builtin-args', test: msg(/(\w+)\(\) expects ((?:exactly|at least|at most) \d+ arguments?), (\d+) given/), vars: (m) => ({ fn: m?.[1] ?? '', need: m?.[2] ?? '', got: m?.[3] ?? '' }) },
  { kind: 'operand-types', test: msg(/Unsupported operand types: (\w+) ([-+*/%]) (\w+)/), vars: (m) => ({ a: m?.[1] ?? '', op: m?.[2] ?? '', b: m?.[3] ?? '' }) },
  { kind: 'non-numeric', test: msg(/non-numeric value|must be of type int\|float, string given/) },
  { kind: 'div-zero', test: msg(/Division by zero|Modulo by zero/) },
  { kind: 'private-access', test: msg(/Cannot access (private|protected) property (\w+)::\$(\w+)/), vars: (m) => ({ vis: m?.[1] ?? '', cls: m?.[2] ?? '', name: m?.[3] ?? '' }) },
  { kind: 'readonly', test: msg(/Cannot modify readonly property \w+::\$(\w+)/), vars: g1('name') },
  { kind: 'array-to-string', test: msg(/Array to string conversion/) },
  { kind: 'undefined-constant', test: msg(/Undefined constant "?([\w:\\]+)"?/), vars: g1('name') },
  { kind: 'unhandled-match', test: msg(/Unhandled match case (.+)$/), vars: g1('val') },
  { kind: 'foreach-type', test: msg(/foreach\(\) argument must be of type array\|object, (\w+) given/), vars: g1('type') },
  { kind: 'thrown', test: msg(/^(?:\w+\\)*\w*Exception: ([\s\S]*)$/), vars: g1('msg') },
];

export function friendly(e: RawError): FriendlyError {
  const label = ({ ParseError: 'Parse error', FatalError: 'Fatal error', Warning: 'Warning', Deprecated: 'Deprecated' } as Record<string, string>)[e.name];
  const real = e.message ? `${label ? `${label}: ` : ''}${e.message}` : e.name;
  for (const r of RULES) {
    const res = r.test(e);
    if (res) {
      const mm = typeof res === 'object' ? res : null;
      const v = r.vars?.(mm, e) ?? {};
      const t = TEXT[r.kind] ?? ES_ERRORS[r.kind];
      return { kind: r.kind, title: fillT(t.title, v), hint: fillT(t.hint, v), real, line: e.line };
    }
  }
  const u = TEXT.unknown ?? ES_ERRORS.unknown;
  return { kind: 'unknown', title: u.title, hint: u.hint, real, line: e.line };
}
