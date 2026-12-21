import type { CoursePack } from './types';
import { ES_ERRORS } from '../errors';

const es: CoursePack = {
  meta: {
    title: 'Kodeboom PHP: aprende PHP rompiéndolo',
    description: 'Aprende PHP, el lenguaje de WordPress y media web, rompiendo código a propósito. Errores explicados de colega a colega, 12 niveles y un inventario como proyecto final. PHP 8.4 de verdad en tu navegador, gratis y sin cuentas.',
  },
  ui: {
    skip: 'Saltar al editor', home: 'Kodeboom, volver al roadmap', progress: 'Tu progreso', statDone: 'Niveles terminados', statCrashes: 'Cosas que has roto', statXp: 'Experiencia',
    levels: 'Niveles', theme: 'Tema', themeMenu: 'Elige un tema', langMenu: 'Elige idioma',
    saveNote: 'Tu progreso se guarda solo en este navegador.', export: 'Descargar progreso', import: 'Cargar progreso',
    level: 'Nivel {n}', levelUpper: 'NIVEL {n}', final: 'FINAL', locked: ' (bloqueado)',
    phases: 'Fases del nivel', tabBreak: '1 · Rómpelo 💥', tabFix: '2 · Arréglalo 🔧', yourCode: 'Tu código',
    run: '▶ Ejecutar', reset: '↺ Empezar de nuevo', preview: 'Vista previa', console: 'Consola',
    line: 'línea {n}', nextFix: 'Ahora, arréglalo →', nextLevel: 'Siguiente nivel →', toRoadmap: 'Ver el roadmap', almost: '🤏 Casi.',
    nudgeBreak: 'Eso no lo ha roto como te pido. Lee el reto otra vez.', nudgeFix: 'Todavía no es lo que pide el reto. Lee el objetivo otra vez.',
    bFirst: 'Primer crash', b25: '25 cosas rotas', bLoop: 'Bucle infinito domado', bFinal: 'Proyecto final terminado', bAll: '{lang} completado',
    userTypes: '⌨️ El usuario escribirá:', pyLoading: '🐘 Cargando PHP…', pyBusy: '🐘 Ejecutando…', pyFailed: '⚠️ PHP no ha arrancado. Recarga la página.', pyReady: '🐘 PHP 8.4 listo',
    resetConfirm: '¿Volver al código del principio de este nivel?', badFile: 'Ese archivo no es un progreso de Kodeboom.', loaded: 'Progreso cargado.', fileName: 'kodeboom-progreso',
    themes: { system: 'Como el sistema', papel: 'Papel', noche: 'Noche', menta: 'Menta', matrix: 'Matrix', uva: 'Uva', chicle: 'Chicle', oceano: 'Océano' },
  },
  errors: ES_ERRORS,
  levels: null,
  code: {},
};
export default es;
