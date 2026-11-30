// Protocolo del sorteo (modo rápido). Ver SEGURIDAD.md para garantías y límites.
//
//  1. Inscripción: cada participante, en SU navegador, genera un token secreto y
//     un par de claves P-256. La privada va en una bóveda cifrada con una clave
//     derivada del token; la pública se publica en `registro`.
//  2. Inicio: el navegador del organizador genera un desarreglo uniforme y cifra
//     para cada participante (con su clave pública) el identificador de la
//     persona a la que le regala. Solo se guardan esos cifrados; la asignación
//     en claro existe un instante en memoria y no se guarda ni se muestra.
//  3. Resultado: cada participante descifra el suyo con su clave privada, en
//     cuanto el sorteo existe, sin esperar a nadie.

import {
  aBase64Url,
  deBase64Url,
  textoABytes,
  bytesATexto,
  generarParECDH,
  exportarPrivada,
  importarPrivada,
  derivarDeToken,
  generarToken,
  cifrarAesGcm,
  descifrarAesGcm,
  cifrarPara,
  descifrarCon,
  TAM_CLAVE_PUBLICA,
} from './cripto.js';
import { generarDesarreglo } from '../utils/derangement.js';

const TAM_ID = 32; // identificador de participante con relleno fijo
export const VERSION_PROTOCOLO = 3;

export class ErrorProtocolo extends Error {
  constructor(codigo, mensaje) {
    super(mensaje);
    this.codigo = codigo;
  }
}

export const contexto = (idIntercambio, epoca) => `${idIntercambio}|${epoca}`;
const aadResultado = (ctx, pid) => `resultado|${ctx}|${pid}`;

/** Orden público y determinista de los participantes (solo para mostrar). */
export function ordenarParticipantes(participantes) {
  return Object.entries(participantes || {})
    .map(([pid, p]) => ({ pid, ...p }))
    .sort((a, b) => a.orden - b.orden || (a.pid < b.pid ? -1 : 1));
}

/**
 * Un registro es de esta versión si solo trae la clave pública. Los de la
 * versión anterior (sorteo entre todos) traían además `grupo` y `prueba`, y su
 * bóveda no sirve para descifrar un resultado de esta versión.
 */
export const registroVigente = (r) =>
  Boolean(r && typeof r.clave === 'string' && r.clave.length === 87 && r.grupo === undefined);

// ---------------------------------------------------------------------------
// 1. Inscripción
// ---------------------------------------------------------------------------

export async function crearCredenciales(idIntercambio, epoca, pid) {
  const token = generarToken();
  const { idBoveda, credencial, claveBoveda } = await derivarDeToken(token, idIntercambio);
  const par = await generarParECDH();
  const contenido = {
    v: VERSION_PROTOCOLO,
    pid,
    epoca,
    privada: await exportarPrivada(par.privada),
    publica: aBase64Url(par.publicaRaw),
  };
  const boveda = await cifrarAesGcm(claveBoveda, textoABytes(JSON.stringify(contenido)), `boveda|${idIntercambio}`);
  return {
    token,
    idBoveda,
    credencial,
    bovedaCifrada: aBase64Url(boveda),
    publico: { clave: contenido.publica },
  };
}

export async function abrirBoveda(token, idIntercambio, bovedaCifrada) {
  const { claveBoveda, credencial } = await derivarDeToken(token, idIntercambio);
  let contenido;
  try {
    const plano = await descifrarAesGcm(claveBoveda, deBase64Url(bovedaCifrada), `boveda|${idIntercambio}`);
    contenido = JSON.parse(bytesATexto(plano));
  } catch {
    throw new ErrorProtocolo('boveda', 'No se pudo abrir tu credencial privada.');
  }
  if (contenido.v !== VERSION_PROTOCOLO) {
    throw new ErrorProtocolo('version', 'Este enlace es de una versión anterior. Pide al organizador que reinicie el sorteo.');
  }
  return {
    pid: contenido.pid,
    epoca: contenido.epoca,
    credencial,
    privada: await importarPrivada(contenido.privada),
    publica: contenido.publica,
  };
}

// ---------------------------------------------------------------------------
// 2. Sorteo (en el navegador del organizador)
// ---------------------------------------------------------------------------

function rellenarId(pid) {
  const b = textoABytes(pid);
  if (b.length > TAM_ID) throw new Error('Identificador demasiado largo');
  const out = new Uint8Array(TAM_ID);
  out.set(b);
  return out;
}

function quitarRelleno(bytes) {
  let fin = bytes.length;
  while (fin > 0 && bytes[fin - 1] === 0) fin--;
  return bytesATexto(bytes.subarray(0, fin));
}

/**
 * Hace el sorteo y devuelve { pid: resultadoCifrado } para todos. Lanza si
 * alguien no tiene un registro vigente. La asignación en claro no sale de
 * esta función.
 */
export async function sortear(ctx, orden, registro) {
  const n = orden.length;
  if (n < 2) throw new ErrorProtocolo('pocos', 'Se necesitan al menos 2 participantes.');
  const claves = orden.map(({ pid, nombre }) => {
    const r = registro?.[pid];
    if (!registroVigente(r)) {
      throw new ErrorProtocolo('pendiente', `${nombre || 'Un participante'} aún no se registra con la versión actual.`);
    }
    const raw = deBase64Url(r.clave);
    if (raw.length !== TAM_CLAVE_PUBLICA) throw new ErrorProtocolo('registro', 'Un registro es inválido.');
    return raw;
  });
  const sigma = generarDesarreglo(n);
  const out = {};
  for (let i = 0; i < n; i++) {
    const { pid } = orden[i];
    const cifrado = await cifrarPara(claves[i], rellenarId(orden[sigma[i]].pid), aadResultado(ctx, pid));
    out[pid] = aBase64Url(cifrado);
  }
  return out;
}

// ---------------------------------------------------------------------------
// 3. Resultado (en el navegador del participante)
// ---------------------------------------------------------------------------

/** Descifra a quién le regala el dueño de la bóveda. Devuelve el pid destino. */
export async function abrirResultado(boveda, ctx, cifrado) {
  let plano;
  try {
    plano = await descifrarCon(boveda.privada, deBase64Url(cifrado), aadResultado(ctx, boveda.pid));
  } catch {
    throw new ErrorProtocolo('resultado', 'No se pudo descifrar tu resultado. Pide al organizador que reinicie el sorteo.');
  }
  const pid = quitarRelleno(plano);
  if (!pid || pid === boveda.pid) {
    throw new ErrorProtocolo('resultado', 'El resultado obtenido es inválido.');
  }
  return pid;
}
