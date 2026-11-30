// Primitivas criptográficas sobre Web Crypto API (sin dependencias externas).
// Curva P-256 (ECDH), HKDF-SHA-256 y AES-256-GCM.

import { bytesAleatorios } from '../utils/aleatorio.js';

const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();

export const TAM_CLAVE_PUBLICA = 65; // punto P-256 sin comprimir
const TAM_IV = 12;
const TAM_TAG = 16;

// ---------- Codificación ----------

export function aBase64Url(bytes) {
  let s = '';
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function deBase64Url(texto) {
  if (typeof texto !== 'string' || !/^[A-Za-z0-9_-]*$/.test(texto)) throw new Error('Formato inválido');
  const b64 = texto.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((texto.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export const textoABytes = (t) => enc.encode(t);
export const bytesATexto = (b) => dec.decode(b);

export function concatenar(...partes) {
  const total = partes.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of partes) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

// ---------- Claves ECDH ----------

const ECDH = { name: 'ECDH', namedCurve: 'P-256' };

export async function generarParECDH() {
  const par = await subtle.generateKey(ECDH, true, ['deriveBits']);
  const publicaRaw = new Uint8Array(await subtle.exportKey('raw', par.publicKey));
  return { privada: par.privateKey, publicaRaw };
}

export async function exportarPrivada(clave) {
  return subtle.exportKey('jwk', clave);
}

export async function importarPrivada(jwk) {
  return subtle.importKey('jwk', jwk, ECDH, false, ['deriveBits']);
}

/** Importa y valida un punto público P-256 (lanza si no es válido). */
export async function importarPublica(raw) {
  if (!(raw instanceof Uint8Array) || raw.length !== TAM_CLAVE_PUBLICA || raw[0] !== 4) {
    throw new Error('Clave pública inválida');
  }
  return subtle.importKey('raw', raw, ECDH, false, []);
}

async function secretoECDH(privada, publicaRaw) {
  const publica = await importarPublica(publicaRaw);
  return new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: publica }, privada, 256));
}

// ---------- HKDF ----------

async function hkdfBits(material, sal, info, bits) {
  const base = await subtle.importKey('raw', material, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(
    await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: sal, info: textoABytes(info) }, base, bits),
  );
}

async function hkdfClave(material, sal, info, algoritmo, usos) {
  const base = await subtle.importKey('raw', material, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: sal, info: textoABytes(info) },
    base,
    { name: algoritmo, length: 256 },
    false,
    usos,
  );
}

// ---------- Token privado del participante ----------

/** Token secreto de 256 bits generado con crypto.getRandomValues(). */
export function generarToken() {
  return aBase64Url(bytesAleatorios(32));
}

export function tokenValido(token) {
  return typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token);
}

/**
 * Del token se derivan, con separación de dominio, tres valores independientes:
 *  - idBoveda: dónde está guardada la bóveda cifrada (no permite descifrarla).
 *  - claveBoveda: clave AES-GCM que descifra la bóveda.
 *  - credencial: secreto de escritura que validan las reglas de Firebase.
 * Ninguno permite recuperar el token ni los otros dos.
 */
export async function derivarDeToken(token, idIntercambio) {
  const material = deBase64Url(token);
  const sal = textoABytes(`intercambios-navidenos|${idIntercambio}`);
  const idBoveda = aBase64Url(await hkdfBits(material, sal, 'id-boveda', 128));
  const credencial = aBase64Url(await hkdfBits(material, sal, 'credencial-escritura', 256));
  const claveBoveda = await hkdfClave(material, sal, 'clave-boveda', 'AES-GCM', ['encrypt', 'decrypt']);
  return { idBoveda, credencial, claveBoveda };
}

// ---------- AES-GCM ----------

export async function cifrarAesGcm(clave, datos, aad) {
  const iv = bytesAleatorios(TAM_IV);
  const ct = new Uint8Array(
    await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: textoABytes(aad) }, clave, datos),
  );
  return concatenar(iv, ct);
}

export async function descifrarAesGcm(clave, blob, aad) {
  if (blob.length < TAM_IV + TAM_TAG) throw new Error('Datos cifrados incompletos');
  const iv = blob.subarray(0, TAM_IV);
  const ct = blob.subarray(TAM_IV);
  return new Uint8Array(
    await subtle.decrypt({ name: 'AES-GCM', iv, additionalData: textoABytes(aad) }, clave, ct),
  );
}

// ---------- Cifrado para un destinatario (ECIES) ----------

/**
 * Cifra `datos` para quien tenga la clave privada de `publicaRaw`: clave ECDH
 * efímera (de un solo uso) + HKDF + AES-256-GCM. Quien cifra no conserva nada
 * que le permita volver a descifrarlo. Formato: publicaEfimera(65) | iv | ct.
 */
export async function cifrarPara(publicaRaw, datos, aad) {
  const efimera = await generarParECDH();
  const secreto = await secretoECDH(efimera.privada, publicaRaw);
  const clave = await hkdfClave(secreto, efimera.publicaRaw, 'cifrado-para', 'AES-GCM', ['encrypt']);
  return concatenar(efimera.publicaRaw, await cifrarAesGcm(clave, datos, aad));
}

/** Descifra lo que `cifrarPara` cifró para la clave pública de `privada`. */
export async function descifrarCon(privada, blob, aad) {
  if (!(blob instanceof Uint8Array) || blob.length < TAM_CLAVE_PUBLICA + TAM_IV + TAM_TAG) {
    throw new Error('Datos cifrados incompletos');
  }
  const efimera = blob.slice(0, TAM_CLAVE_PUBLICA);
  const secreto = await secretoECDH(privada, efimera);
  const clave = await hkdfClave(secreto, efimera, 'cifrado-para', 'AES-GCM', ['decrypt']);
  return descifrarAesGcm(clave, blob.subarray(TAM_CLAVE_PUBLICA), aad);
}
