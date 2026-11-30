// Criptografía de grupo sobre P-256 para el sorteo sin turnos.
//
// Web Crypto no permite operar con puntos de la curva, así que aquí se usa
// @noble/curves (auditada) para:
//  - ElGamal sobre puntos: cifrado que se puede RE-ALEATORIZAR y barajar en
//    cualquier orden (red de mezcla de re-cifrado).
//  - Clave conjunta Y = X1 + … + Xn: nadie puede descifrar solo; cada quien
//    aporta su parte de descifrado x_i · a.
//  - Prueba de conocimiento (Schnorr) de cada clave, contra claves "trampa".
//  - Prueba de igualdad de logaritmos (Chaum–Pedersen, por lotes) de que cada
//    parte de descifrado es correcta.
// Todas las pruebas son no interactivas (Fiat–Shamir con SHA-512) y llevan el
// contexto del intercambio para que no se puedan reutilizar en otro.

import { p256 } from '@noble/curves/nist.js';
import { pippenger } from '@noble/curves/abstract/curve.js';
import { bytesToNumberBE, numberToBytesBE } from '@noble/curves/utils.js';
import { sha256, sha512 } from '@noble/hashes/sha2.js';
import { barajar } from '../utils/aleatorio.js';

const { Point } = p256;
const { Fn } = Point;
const G = Point.BASE;

export const TAM_PUNTO = 33; // comprimido
export const TAM_ESCALAR = 32;
export const TAM_PAR = 2 * TAM_PUNTO; // cifrado ElGamal (a, b)
export const TAM_PRUEBA = 2 * TAM_ESCALAR; // (c, s)

const enc = new TextEncoder();

export class ErrorGrupo extends Error {}

// ---------- Codificación ----------

function concatenar(partes) {
  const total = partes.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of partes) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** Lee un punto comprimido y válido de la curva (nunca el punto al infinito). */
export function leerPunto(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length !== TAM_PUNTO) throw new ErrorGrupo('Punto inválido');
  let p;
  try {
    p = Point.fromBytes(bytes);
  } catch {
    throw new ErrorGrupo('Punto inválido');
  }
  if (p.equals(Point.ZERO)) throw new ErrorGrupo('Punto inválido');
  return p;
}

const puntoABytes = (p) => p.toBytes(true);

/** Convierte un punto sin comprimir (65 bytes, como lo exporta Web Crypto). */
export function puntoDeRaw(raw) {
  if (!(raw instanceof Uint8Array) || raw.length !== 65 || raw[0] !== 4) throw new ErrorGrupo('Punto inválido');
  return leerPunto(Point.fromBytes(raw).toBytes(true));
}

const escalarABytes = (k) => numberToBytesBE(k, TAM_ESCALAR);

function leerEscalar(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length !== TAM_ESCALAR) throw new ErrorGrupo('Escalar inválido');
  const k = bytesToNumberBE(bytes);
  if (k <= 0n || k >= Fn.ORDER) throw new ErrorGrupo('Escalar inválido');
  return k;
}

/** Escalar uniforme en [1, n-1]. */
function escalarAleatorio() {
  return bytesToNumberBE(p256.utils.randomSecretKey());
}

/**
 * Hash a escalar con separación de dominio. Cada parte va precedida de su
 * longitud (sin ambigüedad) y se reduce un hash de 512 bits módulo n (sesgo
 * despreciable).
 */
function hashEscalar(...partes) {
  const bytes = partes.map((p) => (typeof p === 'string' ? enc.encode(p) : p));
  const marcos = [];
  for (const b of bytes) {
    const largo = new Uint8Array(4);
    new DataView(largo.buffer).setUint32(0, b.length);
    marcos.push(largo, b);
  }
  return Fn.create(bytesToNumberBE(sha512(concatenar(marcos))));
}

// ---------- Listas de cifrados ----------

export function leerLista(bytes, n) {
  if (!(bytes instanceof Uint8Array) || bytes.length !== n * TAM_PAR) throw new ErrorGrupo('Lista inválida');
  const lista = [];
  for (let k = 0; k < n; k++) {
    const o = k * TAM_PAR;
    lista.push({ a: leerPunto(bytes.subarray(o, o + TAM_PUNTO)), b: leerPunto(bytes.subarray(o + TAM_PUNTO, o + TAM_PAR)) });
  }
  return lista;
}

const listaABytes = (lista) => concatenar(lista.flatMap(({ a, b }) => [puntoABytes(a), puntoABytes(b)]));

// ---------- Claves ----------

/** Par de claves de grupo: x secreto y X = x·G público. */
export function generarClaveGrupo() {
  const x = escalarAleatorio();
  return { secreta: escalarABytes(x), publica: puntoABytes(G.multiply(x)) };
}

/** Suma de claves públicas (clave conjunta). */
export function sumarClaves(publicas) {
  let Y = Point.ZERO;
  for (const X of publicas) Y = Y.add(leerPunto(X));
  if (Y.equals(Point.ZERO)) throw new ErrorGrupo('Clave conjunta inválida');
  return Y;
}

// ---------- Prueba de conocimiento de la clave (Schnorr) ----------

export function probarClave(secreta, publica, contexto) {
  const x = leerEscalar(secreta);
  const k = escalarAleatorio();
  const R = G.multiply(k);
  const c = hashEscalar('pok', contexto, publica, puntoABytes(R));
  const s = Fn.add(k, Fn.mul(c, x));
  return concatenar([escalarABytes(c), escalarABytes(s)]);
}

export function verificarClave(publica, prueba, contexto) {
  try {
    if (prueba.length !== TAM_PRUEBA) return false;
    const X = leerPunto(publica);
    const c = bytesToNumberBE(prueba.subarray(0, TAM_ESCALAR));
    const s = leerEscalar(prueba.subarray(TAM_ESCALAR));
    if (c >= Fn.ORDER) return false;
    const R = G.multiply(s).subtract(c === 0n ? Point.ZERO : X.multiply(c));
    if (R.equals(Point.ZERO)) return false;
    return hashEscalar('pok', contexto, publica, puntoABytes(R)) === c;
  } catch {
    return false;
  }
}

// ---------- Paso de mezcla (al inscribirse) ----------

/**
 * Agrega la clave propia a la lista, mete el seudónimo propio, re-aleatoriza
 * todo y baraja.
 *  - listaPrevia: bytes de la lista anterior (cifrada con la clave conjunta
 *    anterior), o vacía si es el primer paso.
 *  - secreta: clave de grupo propia x.
 *  - claveNueva: clave conjunta resultante Y' = Y + X (punto).
 *  - seudonimo: punto propio sin comprimir (65 bytes).
 * Convertir (a, b) de Y a Y' es b + x·a; luego se re-aleatoriza con r nuevo:
 * (a + r·G, b + r·Y'). Sin conocer las r, nadie puede relacionar la lista
 * nueva con la anterior.
 */
export function pasoMezcla(listaPrevia, nPrevia, secreta, claveNueva, seudonimo) {
  const x = leerEscalar(secreta);
  const Y = claveNueva;
  const previa = nPrevia ? leerLista(listaPrevia, nPrevia) : [];
  const convertida = previa.map(({ a, b }) => ({ a, b: b.add(a.multiply(x)) }));
  const M = puntoDeRaw(seudonimo);
  const r0 = escalarAleatorio();
  convertida.push({ a: G.multiply(r0), b: M.add(Y.multiply(r0)) });
  const nueva = convertida.map(({ a, b }) => {
    const r = escalarAleatorio();
    return { a: a.add(G.multiply(r)), b: b.add(Y.multiply(r)) };
  });
  return listaABytes(barajar(nueva));
}

// ---------- Parte de descifrado (después de iniciar) ----------

function pesosParte(contexto, publica, listaBytes, partesBytes, n) {
  const pesos = [];
  for (let k = 0; k < n; k++) pesos.push(hashEscalar('pesos', contexto, publica, listaBytes, partesBytes, String(k)) || 1n);
  return pesos;
}

/**
 * Cada participante publica D_k = x·a_k para cada cifrado de la lista final,
 * con una prueba (Chaum–Pedersen por lotes) de que usó la MISMA x de su
 * clave pública. Los pesos dependen de las propias partes, así que no se
 * pueden elegir errores que se cancelen.
 */
export function crearParte(listaBytes, n, secreta, publica, contexto) {
  const x = leerEscalar(secreta);
  const lista = leerLista(listaBytes, n);
  const D = lista.map(({ a }) => a.multiply(x));
  const partesBytes = concatenar(D.map(puntoABytes));
  const pesos = pesosParte(contexto, publica, listaBytes, partesBytes, n);
  const A = pippenger(Point, lista.map((c) => c.a), pesos);
  const Dsum = pippenger(Point, D, pesos);
  const k = escalarAleatorio();
  const R1 = G.multiply(k);
  const R2 = A.multiply(k);
  const c = hashEscalar('dleq', contexto, publica, puntoABytes(A), puntoABytes(Dsum), puntoABytes(R1), puntoABytes(R2));
  const s = Fn.add(k, Fn.mul(c, x));
  return concatenar([partesBytes, escalarABytes(c), escalarABytes(s)]);
}

/** Verifica la parte de un participante. Devuelve los puntos D_k o lanza. */
export function verificarParte(listaBytes, n, publica, parteBytes, contexto) {
  if (!(parteBytes instanceof Uint8Array) || parteBytes.length !== n * TAM_PUNTO + TAM_PRUEBA) {
    throw new ErrorGrupo('Parte de descifrado inválida');
  }
  const lista = leerLista(listaBytes, n);
  const X = leerPunto(publica);
  const partesBytes = parteBytes.subarray(0, n * TAM_PUNTO);
  const D = [];
  for (let k = 0; k < n; k++) D.push(leerPunto(partesBytes.subarray(k * TAM_PUNTO, (k + 1) * TAM_PUNTO)));
  const c = bytesToNumberBE(parteBytes.subarray(n * TAM_PUNTO, n * TAM_PUNTO + TAM_ESCALAR));
  const s = leerEscalar(parteBytes.subarray(n * TAM_PUNTO + TAM_ESCALAR));
  if (c === 0n || c >= Fn.ORDER) throw new ErrorGrupo('Parte de descifrado inválida');
  const pesos = pesosParte(contexto, publica, listaBytes, partesBytes, n);
  const A = pippenger(Point, lista.map((x) => x.a), pesos);
  const Dsum = pippenger(Point, D, pesos);
  const R1 = G.multiply(s).subtract(X.multiply(c));
  const R2 = A.multiply(s).subtract(Dsum.multiply(c));
  if (R1.equals(Point.ZERO) || R2.equals(Point.ZERO)) throw new ErrorGrupo('Parte de descifrado inválida');
  const c2 = hashEscalar('dleq', contexto, publica, puntoABytes(A), puntoABytes(Dsum), puntoABytes(R1), puntoABytes(R2));
  if (c2 !== c) throw new ErrorGrupo('Parte de descifrado inválida');
  return D;
}

/**
 * Con las partes de TODOS: M_k = b_k − Σ D_i,k. Devuelve los seudónimos en
 * el orden final, sin comprimir (65 bytes, para Web Crypto).
 */
export function descifrarLista(listaBytes, n, partes) {
  const lista = leerLista(listaBytes, n);
  return lista.map(({ b }, k) => {
    let M = b;
    for (const D of partes) M = M.subtract(D[k]);
    if (M.equals(Point.ZERO)) throw new ErrorGrupo('Seudónimo inválido');
    return M.toBytes(false);
  });
}

// ---------- Aleatoriedad determinista (asignación) ----------

/**
 * Generador determinista a partir de una semilla pública: SHA-256 en modo
 * contador. Lo usan todos para calcular la MISMA asignación sin que nadie la
 * elija (las posiciones ya están barajadas por todos).
 */
export function rngDeterminista(semilla) {
  let contador = 0;
  let bloque = new Uint8Array(0);
  let pos = 0;
  const palabra = () => {
    if (pos + 4 > bloque.length) {
      const c = new Uint8Array(4);
      new DataView(c.buffer).setUint32(0, contador++);
      bloque = sha256(concatenar([semilla, c]));
      pos = 0;
    }
    const v = new DataView(bloque.buffer, bloque.byteOffset + pos, 4).getUint32(0);
    pos += 4;
    return v;
  };
  return {
    entero(max) {
      const limite = Math.floor(2 ** 32 / max) * max;
      for (;;) {
        const v = palabra();
        if (v < limite) return v % max;
      }
    },
    real() {
      return ((palabra() >>> 5) * 67108864 + (palabra() >>> 6)) / 9007199254740992;
    },
  };
}

export const resumen = (...partes) => sha256(concatenar(partes.map((p) => (typeof p === 'string' ? enc.encode(p) : p))));
