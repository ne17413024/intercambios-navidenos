// Flujo del participante. Todo lo sensible (token, claves privadas, resultado)
// se genera y se usa SOLO en el navegador del participante.

import { ref, set, get, update, serverTimestamp } from 'firebase/database';
import { db } from '../firebase/config.js';
import { asegurarSesion } from './auth.js';
import { derivarDeToken, tokenValido, aBase64Url } from './cripto.js';
import {
  crearCredenciales,
  abrirBoveda,
  contexto,
  validarRegistro,
  leerCadena,
  siguientePaso,
  listaFinal,
  crearParteDescifrado,
  descifrarFinal,
  construirVectorDC,
  revelar,
  ordenarParticipantes,
  ErrorProtocolo,
} from './protocolo.js';
import { esPermisoDenegado } from '../utils/errores.js';
import { aMapaEnlaces } from '../utils/enlaces.js';

const leer = async (ruta) => {
  const snap = await get(ref(db, ruta));
  return snap.exists() ? snap.val() : null;
};

// ---------- Recordar enlace (opcional, decidido por el participante) ----------

const claveLocal = (id) => `intercambios:recordar:${id}`;
export const tokenRecordado = (id) => {
  try {
    const t = localStorage.getItem(claveLocal(id));
    return tokenValido(t) ? t : null;
  } catch {
    return null;
  }
};
export const recordarToken = (id, token) => {
  try {
    localStorage.setItem(claveLocal(id), token);
  } catch {
    /* almacenamiento no disponible */
  }
};
export const olvidarToken = (id) => {
  try {
    localStorage.removeItem(claveLocal(id));
  } catch {
    /* almacenamiento no disponible */
  }
};

// ---------- Registro ----------

async function conReintentos(fn, intentos = 3) {
  let ultimo;
  for (let i = 0; i < intentos; i++) {
    try {
      return await fn();
    } catch (e) {
      ultimo = e;
      if (esPermisoDenegado(e)) break;
      await new Promise((r) => setTimeout(r, 600 * (i + 1)));
    }
  }
  throw ultimo;
}

/** Reclama un nombre y genera las credenciales privadas. Devuelve el token. */
export async function registrarParticipante(idIntercambio, pid) {
  const user = await asegurarSesion();
  const intercambio = await leer(`intercambios/${idIntercambio}`);
  if (!intercambio) throw new ErrorProtocolo('inexistente', 'Este intercambio no existe.');
  if (intercambio.estado !== 'preparacion') {
    throw new ErrorProtocolo('cerrado', 'La inscripción de este intercambio ya está cerrada.');
  }
  const cred = await crearCredenciales(idIntercambio, intercambio.epoca, pid);

  // 1) Bóveda cifrada (sin ella no hay nada que reclamar).
  await conReintentos(() => set(ref(db, `bovedas/${idIntercambio}/${cred.idBoveda}`), cred.bovedaCifrada));
  // 2) Reclamo: falla si otra persona ya se registró con este nombre.
  try {
    await set(ref(db, `secretos/${idIntercambio}/${pid}`), cred.credencial);
  } catch (e) {
    if (esPermisoDenegado(e)) {
      throw new ErrorProtocolo('reclamado', 'Este nombre ya fue registrado. Si no fuiste tú, avisa al organizador.');
    }
    throw e;
  }
  // 3) Sesión de este dispositivo y 4) clave pública de mezcla.
  await conReintentos(() => set(ref(db, `sesiones/${idIntercambio}/${pid}/${user.uid}`), cred.credencial));
  await conReintentos(() =>
    set(ref(db, `registro/${idIntercambio}/${pid}`), { ...cred.publico, fecha: serverTimestamp() }),
  );
  // 5) Paso propio en la cadena de mezcla. Si falla (sin conexión), la página
  //    privada lo reintenta sola la próxima vez que se abra.
  try {
    const boveda = await abrirBoveda(cred.token, idIntercambio, cred.bovedaCifrada);
    await unirseACadena(idIntercambio, boveda);
  } catch {
    /* se reintenta desde el enlace privado */
  }
  return cred.token;
}

// ---------- Apertura del enlace privado ----------

/**
 * Valida el token, descifra la bóveda y vincula este dispositivo.
 * Devuelve la bóveda (claves privadas en memoria, nunca se persisten).
 */
export async function abrirEnlacePrivado(idIntercambio, token) {
  if (!tokenValido(token)) throw new ErrorProtocolo('token', 'El enlace privado está incompleto o es inválido.');
  const user = await asegurarSesion();
  const intercambio = await leer(`intercambios/${idIntercambio}`);
  if (!intercambio) throw new ErrorProtocolo('inexistente', 'Este intercambio ya no existe.');
  const { idBoveda } = await derivarDeToken(token, idIntercambio);
  const cifrada = await leer(`bovedas/${idIntercambio}/${idBoveda}`);
  if (!cifrada) {
    throw new ErrorProtocolo('invalido', 'Este enlace ya no es válido. Es posible que el sorteo se haya reiniciado.');
  }
  const boveda = await abrirBoveda(token, idIntercambio, cifrada);
  if (boveda.epoca !== intercambio.epoca) {
    throw new ErrorProtocolo('invalido', 'Este enlace pertenece a un sorteo anterior que fue reiniciado.');
  }
  try {
    await set(ref(db, `sesiones/${idIntercambio}/${boveda.pid}/${user.uid}`), boveda.credencial);
  } catch (e) {
    if (esPermisoDenegado(e)) {
      throw new ErrorProtocolo('invalido', 'Este enlace fue invalidado por el organizador.');
    }
    throw e;
  }
  const registro = await leer(`registro/${idIntercambio}/${boveda.pid}`);
  if (!registro) throw new ErrorProtocolo('invalido', 'Este enlace fue invalidado por el organizador.');
  if (registro.clave !== boveda.dcPub || registro.grupo !== boveda.grupoPub) {
    throw new ErrorProtocolo('clave', 'Tu registro fue alterado. Pide al organizador que reinicie el sorteo.');
  }
  return boveda;
}

// ---------- Lista de deseos ----------

/**
 * Guarda (o borra, si queda vacía) la lista de deseos del participante. Las
 * reglas solo lo permiten desde un dispositivo vinculado con su credencial.
 */
export async function guardarDeseos(idIntercambio, pid, lista) {
  await set(ref(db, `deseos/${idIntercambio}/${pid}`), aMapaEnlaces(lista));
}

// ---------- Ceremonia ----------

/**
 * Calcula la etapa de la ceremonia a partir de datos públicos y livianos.
 * enCadena: { pid: 'k' } (quién ya barajó); marcas: { pid: { parte, dc } }
 */
export function etapaCeremonia({ intercambio, participantes, registro, enCadena, marcas, alertas }, pidPropio) {
  const orden = ordenarParticipantes(participantes);
  const n = orden.length;
  const m = marcas || {};
  const registrados = orden.filter((p) => registro?.[p.pid]).length;
  const barajados = orden.filter((p) => enCadena?.[p.pid] !== undefined).length;
  const partes = orden.filter((p) => m[p.pid]?.parte).length;
  const sellos = orden.filter((p) => m[p.pid]?.dc).length;
  const indicePropio = orden.findIndex((p) => p.pid === pidPropio);

  let etapa;
  if (alertas && Object.keys(alertas).length) etapa = 'alerta';
  else if (!intercambio || intercambio.estado === 'preparacion') etapa = 'inscripcion';
  else if (sellos === n) etapa = 'listo';
  else if (barajados < n) etapa = 'cadena';
  else if (partes < n) etapa = 'partes';
  else etapa = 'sellado';

  // Quiénes faltan en el paso actual (para avisarles).
  let pendientes = [];
  if (etapa === 'inscripcion') pendientes = orden.filter((p) => !registro?.[p.pid] || enCadena?.[p.pid] === undefined);
  else if (etapa === 'cadena') pendientes = orden.filter((p) => enCadena?.[p.pid] === undefined);
  else if (etapa === 'partes') pendientes = orden.filter((p) => !m[p.pid]?.parte);
  else if (etapa === 'sellado') pendientes = orden.filter((p) => !m[p.pid]?.dc);

  return { orden, n, registrados, barajados, partes, sellos, indicePropio, etapa, pendientes };
}

async function escribirAlerta(idIntercambio, pid, error) {
  const texto = error instanceof ErrorProtocolo ? error.message : 'Se detectó un error de integridad.';
  try {
    await set(ref(db, `sorteo/${idIntercambio}/alertas/${pid}`), texto.slice(0, 200));
  } catch {
    /* ya existe una alerta propia */
  }
}

/** Lee y valida todo lo público que hace falta para el siguiente paso. */
async function leerPublico(idIntercambio, boveda) {
  const [participantes, registro, cadena] = await Promise.all([
    leer(`participantes/${idIntercambio}`),
    leer(`registro/${idIntercambio}`),
    leer(`cadena/${idIntercambio}`),
  ]);
  const orden = ordenarParticipantes(participantes);
  const ctx = contexto(idIntercambio, boveda.epoca);
  const claves = validarRegistro(registro, orden, ctx);
  return { orden, ctx, claves, cadena: leerCadena(cadena, claves) };
}

/**
 * Agrega el paso propio a la cadena de mezcla (si aún no está). Si otra
 * persona toma el mismo lugar al mismo tiempo, las reglas rechazan el segundo
 * intento y se reintenta sobre la cadena nueva.
 */
export async function unirseACadena(idIntercambio, boveda) {
  for (let intento = 0; intento < 6; intento++) {
    const { claves, cadena } = await leerPublico(idIntercambio, boveda);
    const paso = siguientePaso(boveda, cadena, claves);
    if (!paso) return false;
    try {
      await update(ref(db), {
        [`cadena/${idIntercambio}/pasos/${paso.k}`]: { pid: boveda.pid, lista: paso.lista },
        [`cadena/${idIntercambio}/de/${boveda.pid}`]: String(paso.k),
      });
      return true;
    } catch (e) {
      if (!esPermisoDenegado(e)) throw e;
      await new Promise((r) => setTimeout(r, 300 + Math.random() * 900));
    }
  }
  throw new Error('No se pudo completar tu paso de mezcla. Reintentando…');
}

// Las partes son de una sola escritura: una vez completas, el resultado del
// descifrado no cambia y se guarda en memoria para no repetir la verificación.
const cacheFinal = new Map();

async function finalDescifrado(idIntercambio, boveda) {
  const { orden, ctx, claves, cadena } = await leerPublico(idIntercambio, boveda);
  const final = listaFinal(cadena, orden);
  if (!final) throw new ErrorProtocolo('pendiente', 'Aún faltan participantes por barajar.');
  const clave = `${ctx}|${aBase64Url(final)}`;
  if (!cacheFinal.has(clave)) {
    const partes = (await leer(`sorteo/${idIntercambio}/partes`)) || {};
    if (orden.some((p) => !partes[p.pid])) throw new ErrorProtocolo('pendiente', 'Aún faltan partes de descifrado.');
    cacheFinal.set(clave, descifrarFinal(ctx, final, orden, partes, claves));
  }
  return { orden, ctx, claves, final: cacheFinal.get(clave) };
}

/**
 * Ejecuta el siguiente paso pendiente del participante, si le corresponde.
 * Es idempotente: las reglas impiden sobrescrituras, así que dos pestañas a la
 * vez no rompen nada. Ningún paso depende del orden de llegada de los demás.
 */
export async function avanzarCeremonia(idIntercambio, boveda, estado) {
  const { indicePropio, etapa } = estado;
  if (indicePropio < 0) return false;
  const pid = boveda.pid;
  const propias = estado.marcas?.[pid] || {};
  const base = `sorteo/${idIntercambio}`;

  try {
    if ((etapa === 'inscripcion' || etapa === 'cadena') && estado.enCadena?.[pid] === undefined) {
      return await unirseACadena(idIntercambio, boveda);
    }

    if (etapa === 'partes' && !propias.parte) {
      const { orden, ctx, cadena } = await leerPublico(idIntercambio, boveda);
      const final = listaFinal(cadena, orden);
      if (!final) return false;
      const parte = crearParteDescifrado(boveda, ctx, final, orden.length);
      await update(ref(db), { [`${base}/partes/${pid}`]: parte, [`${base}/marcas/${pid}/parte`]: true });
      return true;
    }

    if (etapa === 'sellado' && !propias.dc) {
      const { orden, ctx, claves, final } = await finalDescifrado(idIntercambio, boveda);
      const dc = orden.map((p) => ({ pid: p.pid, clave: claves[p.pid]?.dc }));
      const vector = await construirVectorDC(boveda, ctx, final, orden.length, dc);
      await update(ref(db), { [`${base}/dc/${pid}`]: vector, [`${base}/marcas/${pid}/dc`]: true });
      return true;
    }
  } catch (e) {
    if (e instanceof ErrorProtocolo && e.codigo !== 'pendiente') {
      await escribirAlerta(idIntercambio, pid, e);
      return false;
    }
    if (e instanceof ErrorProtocolo || esPermisoDenegado(e)) return false; // pendiente, o ya hecho en otra pestaña
    throw e;
  }
  return false;
}

/** Descifra localmente a quién le toca regalar. Devuelve el pid destinatario. */
export async function descubrirResultado(idIntercambio, boveda) {
  const { orden, ctx, final } = await finalDescifrado(idIntercambio, boveda);
  const dc = (await leer(`sorteo/${idIntercambio}/dc`)) || {};
  const vectores = orden.map((p) => dc[p.pid]).filter(Boolean);
  return revelar(boveda, ctx, final, orden.length, vectores);
}
