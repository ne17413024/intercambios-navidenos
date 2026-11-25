// Protocolo de sorteo secreto distribuido (sin servidor de confianza).
//
// Resumen (ver SEGURIDAD.md para el análisis completo):
//  1. Registro: cada participante, en SU navegador, genera un token secreto, un
//     par de claves de MEZCLA (pública, ligada a su nombre) y un par de claves de
//     SEUDÓNIMO (secreto). Las claves privadas se guardan en una bóveda cifrada
//     con una clave derivada del token. El organizador nunca ve el token.
//  2. Entrada: cada participante envía su clave pública de seudónimo envuelta en
//     una "cebolla" cifrada en capas con las claves de mezcla de todos.
//  3. Mezcla: por turnos, cada participante quita su capa a TODAS las entradas y
//     las baraja. Mientras al menos un participante sea honesto, nadie (ni el
//     organizador) puede relacionar un seudónimo con una persona.
//  4. El último mezclador publica la lista final de seudónimos y un desarreglo
//     aleatorio sigma: el seudónimo en la posición i le regala al de sigma[i].
//  5. Sellado (DC-net): cada participante cifra su identificador para quien le
//     regala (con ECDH entre ambos seudónimos) y lo coloca en la ranura de ese
//     seudónimo dentro de un vector enmascarado con rellenos compartidos por
//     pares. Al combinar los vectores de todos los rellenos se cancelan, pero
//     nadie sabe quién escribió cada ranura.
//  6. Revelación: cada participante combina los vectores, abre SOLO su ranura y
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
  cifrarParaClave,
  descifrarConClave,
  claveSello,
  rellenoCompartido,
  xorEn,
  igualesBytes,
  TAM_CLAVE_PUBLICA,
  SOBRECOSTE_CAPA,
} from './cripto.js';
import { barajar } from '../utils/aleatorio.js';
import { generarDesarreglo, esDesarregloValido } from '../utils/derangement.js';

const TAM_ID = 32; // identificador de participante con relleno fijo
export const TAM_RANURA = 12 + TAM_ID + 16; // iv + texto + etiqueta GCM

export class ErrorProtocolo extends Error {
  constructor(codigo, mensaje) {
    super(mensaje);
    this.codigo = codigo;
  }
}

const contexto = (idIntercambio, epoca) => `${idIntercambio}|${epoca}`;

/** Orden público y determinista de los participantes (turnos de mezcla). */
export function ordenarParticipantes(participantes) {
  return Object.entries(participantes || {})
    .map(([pid, p]) => ({ pid, ...p }))
    .sort((a, b) => a.orden - b.orden || (a.pid < b.pid ? -1 : 1));
}

// ---------------------------------------------------------------------------
// 1. Registro
// ---------------------------------------------------------------------------

export async function crearCredenciales(idIntercambio, epoca, pid) {
  const token = generarToken();
  const { idBoveda, credencial, claveBoveda } = await derivarDeToken(token, idIntercambio);
  const mezcla = await generarParECDH();
  const seudo = await generarParECDH();
  const contenido = {
    v: 1,
    pid,
    epoca,
    mezcla: await exportarPrivada(mezcla.privada),
    mezclaPub: aBase64Url(mezcla.publicaRaw),
    seudo: await exportarPrivada(seudo.privada),
    seudoPub: aBase64Url(seudo.publicaRaw),
  };
  const boveda = await cifrarAesGcm(claveBoveda, textoABytes(JSON.stringify(contenido)), `boveda|${idIntercambio}`);
  return {
    token,
    idBoveda,
    credencial,
    bovedaCifrada: aBase64Url(boveda),
    claveMezclaPublica: contenido.mezclaPub,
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
  return {
    pid: contenido.pid,
    epoca: contenido.epoca,
    credencial,
    mezclaPriv: await importarPrivada(contenido.mezcla),
    mezclaPub: contenido.mezclaPub,
    seudoPriv: await importarPrivada(contenido.seudo),
    seudoPub: contenido.seudoPub,
  };
}

// ---------------------------------------------------------------------------
// 2. Entrada (cebolla)
// ---------------------------------------------------------------------------

const tamEsperado = (capasRestantes) => TAM_CLAVE_PUBLICA + capasRestantes * SOBRECOSTE_CAPA;

/** clavesMezcla: claves públicas (base64url) en orden de turno. */
export async function construirEntrada(boveda, idIntercambio, clavesMezcla) {
  const ctx = contexto(idIntercambio, boveda.epoca);
  let carga = deBase64Url(boveda.seudoPub);
  for (let m = clavesMezcla.length - 1; m >= 0; m--) {
    carga = await cifrarParaClave(deBase64Url(clavesMezcla[m]), carga, `mezcla|${ctx}|${m}`);
  }
  return aBase64Url(carga);
}

// ---------------------------------------------------------------------------
// 3. Mezcla
// ---------------------------------------------------------------------------

export function listaInicial(entradas, n) {
  const lista = Object.values(entradas || {}).sort();
  if (lista.length !== n) throw new ErrorProtocolo('entradas', 'Faltan entradas de participantes.');
  return lista;
}

/** El mezclador `indice` quita su capa, valida y baraja. El último genera sigma. */
export async function mezclar(boveda, idIntercambio, indice, n, listaEntrada) {
  const ctx = contexto(idIntercambio, boveda.epoca);
  if (!Array.isArray(listaEntrada) || listaEntrada.length !== n) {
    throw new ErrorProtocolo('mezcla', 'La lista recibida no tiene el tamaño correcto.');
  }
  if (new Set(listaEntrada).size !== n) throw new ErrorProtocolo('mezcla', 'Se detectaron entradas duplicadas.');
  const esperadoEntrada = tamEsperado(n - indice);
  const salida = [];
  for (const item of listaEntrada) {
    const bytes = deBase64Url(item);
    if (bytes.length !== esperadoEntrada) throw new ErrorProtocolo('mezcla', 'Se detectó una entrada alterada.');
    let interior;
    try {
      interior = await descifrarConClave(boveda.mezclaPriv, bytes, `mezcla|${ctx}|${indice}`);
    } catch {
      throw new ErrorProtocolo('mezcla', 'Se detectó una entrada alterada.');
    }
    salida.push(aBase64Url(interior));
  }
  if (new Set(salida).size !== n) throw new ErrorProtocolo('mezcla', 'Se detectaron entradas duplicadas.');
  const lista = barajar(salida);
  const esUltimo = indice === n - 1;
  if (esUltimo) {
    for (const s of lista) await importarPublica(deBase64Url(s)).catch(() => {
      throw new ErrorProtocolo('mezcla', 'La lista final contiene una clave inválida.');
    });
    return { lista, sigma: generarDesarreglo(n) };
  }
  return { lista };
}

// ---------------------------------------------------------------------------
// 4. Validación de la lista final
// ---------------------------------------------------------------------------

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
// 5. Sellado anónimo (DC-net)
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
 * participantesMezcla: [{ pid, clave }] con las claves públicas de mezcla de
 * TODOS los participantes (incluido el propio).
 */
export async function construirVectorDC(boveda, idIntercambio, final, n, participantesMezcla) {
  const ctx = contexto(idIntercambio, boveda.epoca);
  const posicion = await validarFinal(boveda, final, n);
  const ranuraDestino = final.sigma.indexOf(posicion); // quien me regala
  const clave = await claveSello(boveda.seudoPriv, deBase64Url(final.lista[ranuraDestino]), ctx);
  const sello = await cifrarAesGcm(clave, rellenarId(boveda.pid), `sello|${ctx}|${ranuraDestino}`);

  const vector = new Uint8Array(n * TAM_RANURA);
  vector.set(sello, ranuraDestino * TAM_RANURA);
  let propiaEncontrada = false;
  for (const { pid, clave: pub } of participantesMezcla) {
    if (pid === boveda.pid) {
      if (pub !== boveda.mezclaPub) throw new ErrorProtocolo('clave', 'Tu clave pública registrada fue alterada.');
      propiaEncontrada = true;
      continue;
    }
    xorEn(vector, await rellenoCompartido(boveda.mezclaPriv, deBase64Url(pub), ctx, vector.length));
  }
  if (!propiaEncontrada || participantesMezcla.length !== n) {
    throw new ErrorProtocolo('clave', 'El registro de participantes es inconsistente.');
  }
  return aBase64Url(vector);
}

// ---------------------------------------------------------------------------
// 6. Revelación
// ---------------------------------------------------------------------------

/** Devuelve el pid de la persona a la que le regala el dueño de la bóveda. */
export async function revelar(boveda, idIntercambio, final, n, vectores) {
  const ctx = contexto(idIntercambio, boveda.epoca);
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
