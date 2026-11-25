// Aleatoriedad criptográfica basada exclusivamente en crypto.getRandomValues().

const cryptoApi = globalThis.crypto;

/** Entero uniforme en [0, max) sin sesgo de módulo. */
export function enteroAleatorio(max) {
  if (!Number.isInteger(max) || max <= 0 || max > 2 ** 32) {
    throw new RangeError('Rango inválido');
  }
  const limite = Math.floor(2 ** 32 / max) * max; // descarta la cola sesgada
  const buf = new Uint32Array(1);
  for (;;) {
    cryptoApi.getRandomValues(buf);
    if (buf[0] < limite) return buf[0] % max;
  }
}

/** Real uniforme en [0, 1) con 53 bits de precisión. */
export function realAleatorio() {
  const buf = new Uint32Array(2);
  cryptoApi.getRandomValues(buf);
  const alto = buf[0] >>> 5; // 27 bits
  const bajo = buf[1] >>> 6; // 26 bits
  return (alto * 67108864 + bajo) / 9007199254740992;
}

export function bytesAleatorios(n) {
  const b = new Uint8Array(n);
  cryptoApi.getRandomValues(b);
  return b;
}

/** Fisher–Yates con aleatoriedad criptográfica (copia). */
export function barajar(lista) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = enteroAleatorio(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const ALFABETO = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Identificador aleatorio no predecible. */
export function idAleatorio(longitud = 16) {
  let s = '';
  for (let i = 0; i < longitud; i++) s += ALFABETO[enteroAleatorio(ALFABETO.length)];
  return s;
}
