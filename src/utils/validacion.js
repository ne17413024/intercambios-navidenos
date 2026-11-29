import { MAX_PARTICIPANTES } from './derangement.js';
import { claveComparacion, normalizarNombre } from './formato.js';

export const MAX_NOMBRE_PARTICIPANTE = 40;

/** Error de un nombre nuevo frente a la lista actual (o null si es válido). */
export function errorNombreParticipante(nombre, lista, indiceIgnorado = -1) {
  const limpio = normalizarNombre(nombre);
  if (!limpio) return 'Escribe un nombre.';
  if (limpio.length > MAX_NOMBRE_PARTICIPANTE) return `Máximo ${MAX_NOMBRE_PARTICIPANTE} caracteres.`;
  const clave = claveComparacion(limpio);
  if (lista.some((p, i) => i !== indiceIgnorado && claveComparacion(p.nombre) === clave)) {
    return 'Ese nombre ya está en la lista.';
  }
  return null;
}

const aNumero = (v) => (v === '' || v === null || v === undefined ? null : Number(v));

export function validarIntercambio(f) {
  const errores = {};
  if (!f.nombre.trim()) errores.nombre = 'Ponle un nombre a tu intercambio.';
  else if (f.nombre.trim().length > 80) errores.nombre = 'Máximo 80 caracteres.';
  if (f.descripcion.length > 500) errores.descripcion = 'Máximo 500 caracteres.';
  if (!f.fecha) errores.fecha = 'Elige la fecha del evento.';

  const min = aNumero(f.presupuestoMin);
  const max = aNumero(f.presupuestoMax);
  if (min !== null && (!Number.isFinite(min) || min < 0)) errores.presupuestoMin = 'Monto inválido.';
  if (max !== null && (!Number.isFinite(max) || max < 0)) errores.presupuestoMax = 'Monto inválido.';
  if (min !== null && max !== null && !errores.presupuestoMin && !errores.presupuestoMax && min > max) {
    errores.presupuestoMax = 'El máximo no puede ser menor que el mínimo.';
  }

  const lista = f.participantes;
  if (lista.length < 2) errores.participantes = 'Agrega al menos 2 participantes.';
  else if (lista.length > MAX_PARTICIPANTES) errores.participantes = `Máximo ${MAX_PARTICIPANTES} participantes.`;
  else if (lista.some((p, i) => errorNombreParticipante(p.nombre, lista, i))) {
    errores.participantes = 'Revisa los nombres: no puede haber vacíos ni repetidos.';
  }
  return errores;
}

export function aDatos(f) {
  return {
    nombre: normalizarNombre(f.nombre),
    descripcion: f.descripcion.trim(),
    fecha: f.fecha,
    presupuestoMin: aNumero(f.presupuestoMin),
    presupuestoMax: aNumero(f.presupuestoMax),
    participantes: f.participantes.map((p) => ({ pid: p.pid, nombre: normalizarNombre(p.nombre) })),
    ideas: f.ideas || [],
  };
}
