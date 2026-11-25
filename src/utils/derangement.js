// Generación uniforme de permutaciones sin puntos fijos (desarreglos).
//
// Algoritmo de Martínez, Panholzer y Prodinger, "Generating random derangements"
// (ANALCO 2008). Produce un desarreglo uniformemente distribuido entre los D(n)
// posibles, en tiempo lineal esperado, sin el esquema ingenuo de "barajar y
// repetir hasta que no haya autoasignaciones". Aquí el índice j se elige entre
// los candidatos no marcados de forma directa (sin bucles de rechazo).

import { enteroAleatorio, realAleatorio } from './aleatorio.js';

export const MAX_PARTICIPANTES = 30;

/** Números de desarreglos D(0..n): D0=1, D1=0, Dn=(n-1)(Dn-1 + Dn-2). */
function numerosDesarreglo(n) {
  const d = [1, 0];
  for (let k = 2; k <= n; k++) d[k] = (k - 1) * (d[k - 1] + d[k - 2]);
  return d;
}

/**
 * Devuelve un arreglo A de longitud n tal que A[i] !== i para todo i y A es una
 * permutación de 0..n-1. Interpretación: la posición i le regala a A[i].
 */
export function generarDesarreglo(n, rng = { entero: enteroAleatorio, real: realAleatorio }) {
  if (!Number.isInteger(n) || n < 2) throw new RangeError('Se necesitan al menos 2 elementos');
  if (n > 170) throw new RangeError('Demasiados elementos');
  const D = numerosDesarreglo(n);
  const A = Array.from({ length: n }, (_, i) => i);
  const marcado = new Array(n).fill(false);
  let i = n - 1;
  let u = n;
  while (u >= 2) {
    if (!marcado[i]) {
      const candidatos = [];
      for (let k = 0; k < i; k++) if (!marcado[k]) candidatos.push(k);
      const j = candidatos[rng.entero(candidatos.length)];
      [A[i], A[j]] = [A[j], A[i]];
      if (rng.real() < ((u - 1) * D[u - 2]) / D[u]) {
        marcado[j] = true; // se cierra un ciclo de longitud 2
        u--;
      }
      u--;
    }
    i--;
  }
  return A;
}

/** Comprueba que sigma sea una permutación de 0..n-1 sin puntos fijos. */
export function esDesarregloValido(sigma, n) {
  if (!Array.isArray(sigma) || sigma.length !== n || n < 2) return false;
  const visto = new Array(n).fill(false);
  for (let i = 0; i < n; i++) {
    const v = sigma[i];
    if (!Number.isInteger(v) || v < 0 || v >= n || v === i || visto[v]) return false;
    visto[v] = true;
  }
  return true;
}
