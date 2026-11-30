// Protocolo de sorteo secreto distribuido, SIN TURNOS (sin servidor de confianza).
//
// Resumen (ver SEGURIDAD.md para el análisis completo):
//  1. Inscripción: cada participante, en SU navegador, genera un token secreto y
//     tres pares de claves: GRUPO (ElGamal, con prueba de conocimiento), DC
//     (rellenos de la DC-net) y SEUDÓNIMO (secreto). Las privadas van en una
//     bóveda cifrada con una clave derivada del token.
//  2. Cadena de mezcla (en la misma inscripción, en el orden en que llegue la
//     gente): el participante toma la lista cifrada anterior, le suma su clave
//     de grupo, mete su seudónimo cifrado, re-aleatoriza todo y lo baraja.
//     Nadie puede relacionar una posición con una persona mientras al menos otro
//     participante sea honesto.
//  3. Partes de descifrado (tras iniciar, en cualquier orden): cada quien
//     publica su parte x_i·a_k con una prueba de que es correcta. Con las de
//     todos aparece la lista final de seudónimos. La asignación sigma se deriva
//     de la propia lista (nadie la elige).
//  4. Sellado (DC-net, en cualquier orden): cada participante cifra su
//     identificador para quien le regala (ECDH entre seudónimos) y lo pone en la
//     ranura de ese seudónimo dentro de un vector enmascarado con rellenos
//     compartidos por pares.
//  5. Revelación: cada participante combina los vectores, abre SOLO su ranura y
//     descifra localmente el identificador de la persona a la que le regala.

import {
  aBase64Url,
  deBase64Url,
  textoABytes,
  bytesATexto,
  generarParECDH,
  exportarPrivada,
  importarPrivada,
  importarPublica,
  derivarDeToken,
  generarToken,
  cifrarAesGcm,
  descifrarAesGcm,
  claveSello,
  rellenoCompartido,
  xorEn,
  igualesBytes,
} from './cripto.js';
import {
  generarClaveGrupo,
  probarClave,
  verificarClave,
  sumarClaves,
  pasoMezcla,
  crearParte,
  verificarParte,
  descifrarLista,
  rngDeterminista,
  resumen,
  leerLista,
  TAM_PAR,
} from './grupo.js';
import { generarDesarreglo, esDesarregloValido } from '../utils/derangement.js';

const TAM_ID = 32; // identificador de participante con relleno fijo
export const TAM_RANURA = 12 + TAM_ID + 16; // iv + texto + etiqueta GCM
export const VERSION_PROTOCOLO = 2;

export class ErrorProtocolo extends Error {
  constructor(codigo, mensaje) {
    super(mensaje);
    this.codigo = codigo;
  }
}

export const contexto = (idIntercambio, epoca) => `${idIntercambio}|${epoca}`;
const contextoClave = (ctx, pid) => `${ctx}|clave|${pid}`;
const contextoParte = (ctx, pid) => `${ctx}|parte|${pid}`;

/** Orden público y determinista de los participantes (solo para mostrar). */
export function ordenarParticipantes(participantes) {
  return Object.entries(participantes || {})
    .map(([pid, p]) => ({ pid, ...p }))
    .sort((a, b) => a.orden - b.orden || (a.pid < b.pid ? -1 : 1));
}

// ---------------------------------------------------------------------------
// 1. Inscripción
// ---------------------------------------------------------------------------

export async function crearCredenciales(idIntercambio, epoca, pid) {
  const token = generarToken();
  const { idBoveda, credencial, claveBoveda } = await derivarDeToken(token, idIntercambio);
  const dc = await generarParECDH();
  const seudo = await generarParECDH();
  const grupo = generarClaveGrupo();
  const prueba = probarClave(grupo.secreta, grupo.publica, contextoClave(contexto(idIntercambio, epoca), pid));
  const contenido = {
    v: VERSION_PROTOCOLO,
    pid,
    epoca,
    dc: await exportarPrivada(dc.privada),
    dcPub: aBase64Url(dc.publicaRaw),
    grupo: aBase64Url(grupo.secreta),
    grupoPub: aBase64Url(grupo.publica),
    seudo: await exportarPrivada(seudo.privada),
    seudoPub: aBase64Url(seudo.publicaRaw),
  };
  const boveda = await cifrarAesGcm(claveBoveda, textoABytes(JSON.stringify(contenido)), `boveda|${idIntercambio}`);
  return {
    token,
    idBoveda,
    credencial,
    bovedaCifrada: aBase64Url(boveda),
    publico: { clave: contenido.dcPub, grupo: contenido.grupoPub, prueba: aBase64Url(prueba) },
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
    dcPriv: await importarPrivada(contenido.dc),
    dcPub: contenido.dcPub,
    grupo: deBase64Url(contenido.grupo),
    grupoPub: contenido.grupoPub,
    seudoPriv: await importarPrivada(contenido.seudo),
    seudoPub: contenido.seudoPub,
  };
}

/**
 * Verifica el registro público de todos (formato y prueba de conocimiento de
 * cada clave de grupo). Devuelve { pid: { dc, grupo } } o lanza.
 */
const clavesVerificadas = new Set(); // los registros no cambian: se verifica cada uno una vez

export function validarRegistro(registro, orden, ctx) {
  const out = {};
  for (const { pid } of orden) {
    const r = registro?.[pid];
    if (!r) continue;
    const firma = `${contextoClave(ctx, pid)}|${r.clave}|${r.grupo}|${r.prueba}`;
    let ok = clavesVerificadas.has(firma);
    if (!ok) {
      try {
        ok = typeof r.clave === 'string' && deBase64Url(r.clave).length === 65 &&
          verificarClave(deBase64Url(r.grupo), deBase64Url(r.prueba), contextoClave(ctx, pid));
      } catch {
        ok = false;
      }
      if (ok) clavesVerificadas.add(firma);
    }
    if (!ok) throw new ErrorProtocolo('registro', 'El registro de un participante es inválido: el sorteo fue manipulado.');
    out[pid] = { dc: r.clave, grupo: r.grupo };
  }
  return out;
}

// ---------------------------------------------------------------------------
// 2. Cadena de mezcla
// ---------------------------------------------------------------------------

/**
 * Valida la forma de la cadena publicada: pasos 0..m-1 contiguos, cada uno de
 * un participante registrado distinto y con k+1 cifrados.
 * cadena: { pasos: { k: { pid, lista } }, de: { pid: 'k' } }
 */
export function leerCadena(cadena, claves) {
  const pasosObj = cadena?.pasos || {};
  const m = Object.keys(pasosObj).length;
  const pasos = [];
  const vistos = new Set();
  for (let k = 0; k < m; k++) {
    const p = pasosObj[k];
    if (!p || typeof p.pid !== 'string' || !claves[p.pid] || vistos.has(p.pid) || cadena?.de?.[p.pid] !== String(k)) {
      throw new ErrorProtocolo('cadena', 'La cadena de mezcla es inválida: el sorteo fue manipulado.');
    }
    let lista;
    try {
      lista = deBase64Url(p.lista);
    } catch {
      lista = null;
    }
    if (!lista || lista.length !== (k + 1) * TAM_PAR) {
      throw new ErrorProtocolo('cadena', 'La cadena de mezcla es inválida: el sorteo fue manipulado.');
    }
    vistos.add(p.pid);
    pasos.push({ pid: p.pid, lista });
  }
  return { pasos, m, pids: vistos };
}

/** Calcula el siguiente paso de la cadena para este participante. */
export function siguientePaso(boveda, cadenaLeida, claves) {
  if (cadenaLeida.pids.has(boveda.pid)) return null;
  if (claves[boveda.pid]?.grupo !== boveda.grupoPub) {
    throw new ErrorProtocolo('clave', 'Tu clave pública registrada fue alterada.');
  }
  const { pasos, m } = cadenaLeida;
  const publicas = [...pasos.map((p) => deBase64Url(claves[p.pid].grupo)), deBase64Url(boveda.grupoPub)];
  const Y = sumarClaves(publicas);
  const previa = m ? pasos[m - 1].lista : new Uint8Array(0);
  const lista = pasoMezcla(previa, m, boveda.grupo, Y, deBase64Url(boveda.seudoPub));
  return { k: m, lista: aBase64Url(lista) };
}

/** La lista final existe cuando todos los participantes están en la cadena. */
export function listaFinal(cadenaLeida, orden) {
  const n = orden.length;
  if (cadenaLeida.m !== n || orden.some((p) => !cadenaLeida.pids.has(p.pid))) return null;
  return cadenaLeida.pasos[n - 1].lista;
}

// ---------------------------------------------------------------------------
// 3. Partes de descifrado y asignación
// ---------------------------------------------------------------------------

export function crearParteDescifrado(boveda, ctx, final, n) {
  return aBase64Url(crearParte(final, n, boveda.grupo, deBase64Url(boveda.grupoPub), contextoParte(ctx, boveda.pid)));
}

/**
 * Verifica las partes de TODOS, descifra la lista de seudónimos y deriva la
 * asignación. Devuelve { lista: [seudónimo base64url], sigma }.
 */
export function descifrarFinal(ctx, final, orden, partes, claves) {
  const n = orden.length;
  leerLista(final, n);
  const todas = [];
  for (const { pid } of orden) {
    if (!partes?.[pid]) throw new ErrorProtocolo('pendiente', 'Aún faltan partes de descifrado.');
    try {
      todas.push(verificarParte(final, n, deBase64Url(claves[pid].grupo), deBase64Url(partes[pid]), contextoParte(ctx, pid)));
    } catch {
      throw new ErrorProtocolo('parte', 'Una parte de descifrado es inválida: el sorteo fue manipulado.');
    }
  }
  let seudonimos;
  try {
    seudonimos = descifrarLista(final, n, todas).map(aBase64Url);
  } catch {
    throw new ErrorProtocolo('final', 'La lista final del sorteo es inválida.');
  }
  if (new Set(seudonimos).size !== n) throw new ErrorProtocolo('final', 'La lista final contiene seudónimos repetidos.');
  const sigma = generarDesarreglo(n, rngDeterminista(resumen('sigma', ctx, final)));
  return { lista: seudonimos, sigma };
}

/** Verifica la lista final y devuelve la posición propia. */
export async function validarFinal(boveda, final, n) {
  const { lista, sigma } = final || {};
  if (!Array.isArray(lista) || lista.length !== n || new Set(lista).size !== n) {
    throw new ErrorProtocolo('final', 'La lista final del sorteo es inválida.');
  }
  if (!esDesarregloValido(sigma, n)) throw new ErrorProtocolo('final', 'La asignación final es inválida.');
  for (const s of lista) {
    try {
      await importarPublica(deBase64Url(s));
    } catch {
      throw new ErrorProtocolo('final', 'La lista final contiene una clave inválida.');
    }
  }
  const posicion = lista.indexOf(boveda.seudoPub);
  if (posicion < 0) {
    throw new ErrorProtocolo('ausente', 'Tu seudónimo no aparece en la lista final: el sorteo fue manipulado.');
  }
  return posicion;
}

// ---------------------------------------------------------------------------
// 4. Sellado anónimo (DC-net)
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
 * participantesDC: [{ pid, clave }] con las claves públicas DC de TODOS los
 * participantes (incluido el propio).
 */
export async function construirVectorDC(boveda, ctx, final, n, participantesDC) {
  const posicion = await validarFinal(boveda, final, n);
  const ranuraDestino = final.sigma.indexOf(posicion); // quien me regala
  const clave = await claveSello(boveda.seudoPriv, deBase64Url(final.lista[ranuraDestino]), ctx);
  const sello = await cifrarAesGcm(clave, rellenarId(boveda.pid), `sello|${ctx}|${ranuraDestino}`);

  const vector = new Uint8Array(n * TAM_RANURA);
  vector.set(sello, ranuraDestino * TAM_RANURA);
  let propiaEncontrada = false;
  for (const { pid, clave: pub } of participantesDC) {
    if (pid === boveda.pid) {
      if (pub !== boveda.dcPub) throw new ErrorProtocolo('clave', 'Tu clave pública registrada fue alterada.');
      propiaEncontrada = true;
      continue;
    }
    xorEn(vector, await rellenoCompartido(boveda.dcPriv, deBase64Url(pub), ctx, vector.length));
  }
  if (!propiaEncontrada || participantesDC.length !== n) {
    throw new ErrorProtocolo('clave', 'El registro de participantes es inconsistente.');
  }
  return aBase64Url(vector);
}

// ---------------------------------------------------------------------------
// 5. Revelación
// ---------------------------------------------------------------------------

/** Devuelve el pid de la persona a la que le regala el dueño de la bóveda. */
export async function revelar(boveda, ctx, final, n, vectores) {
  const posicion = await validarFinal(boveda, final, n);
  if (!Array.isArray(vectores) || vectores.length !== n) {
    throw new ErrorProtocolo('pendiente', 'Aún faltan participantes por completar el sorteo.');
  }
  const total = new Uint8Array(n * TAM_RANURA);
  for (const v of vectores) {
    const b = deBase64Url(v);
    if (b.length !== total.length) throw new ErrorProtocolo('dc', 'Se detectó un sello alterado.');
    xorEn(total, b);
  }
  const ranura = total.subarray(posicion * TAM_RANURA, (posicion + 1) * TAM_RANURA);
  const clave = await claveSello(boveda.seudoPriv, deBase64Url(final.lista[final.sigma[posicion]]), ctx);
  let plano;
  try {
    plano = await descifrarAesGcm(clave, ranura, `sello|${ctx}|${posicion}`);
  } catch {
    throw new ErrorProtocolo('dc', 'No se pudo descifrar tu resultado: los datos fueron alterados.');
  }
  const pid = quitarRelleno(plano);
  if (pid === boveda.pid || igualesBytes(textoABytes(pid), new Uint8Array(0))) {
    throw new ErrorProtocolo('dc', 'El resultado obtenido es inválido.');
  }
  return pid;
}
