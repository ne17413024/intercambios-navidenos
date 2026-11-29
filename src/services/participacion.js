// Flujo del participante. Todo lo sensible (token, claves privadas, resultado)
// se genera y se usa SOLO en el navegador del participante.

import { ref, set, get, update, serverTimestamp } from 'firebase/database';
import { db } from '../firebase/config.js';
import { asegurarSesion } from './auth.js';
import { derivarDeToken, tokenValido } from './cripto.js';
import {
  crearCredenciales,
  abrirBoveda,
  construirEntrada,
  listaInicial,
  mezclar,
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
    set(ref(db, `registro/${idIntercambio}/${pid}`), { clave: cred.claveMezclaPublica, fecha: serverTimestamp() }),
  );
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
  if (registro.clave !== boveda.mezclaPub) {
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
 * marcas: { pid: { entrada, ronda, dc } }
 */
export function etapaCeremonia({ intercambio, participantes, registro, marcas, alertas }, pidPropio) {
  const orden = ordenarParticipantes(participantes);
  const n = orden.length;
  const m = marcas || {};
  const registrados = orden.filter((p) => registro?.[p.pid]).length;
  const entradas = orden.filter((p) => m[p.pid]?.entrada).length;
  const rondas = orden.filter((p) => m[p.pid]?.ronda).length;
  const sellos = orden.filter((p) => m[p.pid]?.dc).length;
  let turno = null; // primer mezclador pendiente
  if (entradas === n) turno = orden.find((p) => !m[p.pid]?.ronda) || null;
  const indicePropio = orden.findIndex((p) => p.pid === pidPropio);

  let etapa;
  if (alertas && Object.keys(alertas).length) etapa = 'alerta';
  else if (!intercambio || intercambio.estado === 'preparacion') etapa = 'inscripcion';
  else if (sellos === n) etapa = 'listo';
  else if (entradas < n) etapa = 'entradas';
  else if (rondas < n) etapa = 'mezcla';
  else etapa = 'sellado';

  return { orden, n, registrados, entradas, rondas, sellos, turno, indicePropio, etapa };
}

async function escribirAlerta(idIntercambio, pid, error) {
  const texto = error instanceof ErrorProtocolo ? error.message : 'Se detectó un error de integridad.';
  try {
    await set(ref(db, `sorteo/${idIntercambio}/alertas/${pid}`), texto.slice(0, 200));
  } catch {
    /* ya existe una alerta propia */
  }
}

/**
 * Ejecuta el siguiente paso pendiente del participante, si le corresponde.
 * Devuelve true si escribió algo. Es idempotente: las reglas impiden
 * sobrescrituras, así que dos pestañas a la vez no rompen nada.
 */
export async function avanzarCeremonia(idIntercambio, boveda, estado) {
  const { orden, n, indicePropio, etapa, turno } = estado;
  if (indicePropio < 0) return false;
  const pid = boveda.pid;
  const propias = estado.marcas?.[pid] || {};
  const base = `sorteo/${idIntercambio}`;

  try {
    if (etapa === 'entradas' && !propias.entrada) {
      const registro = (await leer(`registro/${idIntercambio}`)) || {};
      const claves = orden.map((p) => registro[p.pid]?.clave);
      if (claves.some((c) => !c)) throw new ErrorProtocolo('registro', 'Hay participantes sin registrar.');
      if (registro[pid].clave !== boveda.mezclaPub) {
        throw new ErrorProtocolo('clave', 'Tu clave pública registrada fue alterada.');
      }
      const entrada = await construirEntrada(boveda, idIntercambio, claves);
      await update(ref(db), { [`${base}/entradas/${pid}`]: entrada, [`${base}/marcas/${pid}/entrada`]: true });
      return true;
    }

    if (etapa === 'mezcla' && !propias.ronda && turno?.pid === pid) {
      let lista;
      if (indicePropio === 0) {
        lista = listaInicial(await leer(`${base}/entradas`), n);
      } else {
        const previa = await leer(`${base}/rondas/${orden[indicePropio - 1].pid}`);
        if (!previa) return false;
        lista = JSON.parse(previa).lista;
      }
      const salida = await mezclar(boveda, idIntercambio, indicePropio, n, lista);
      await update(ref(db), {
        [`${base}/rondas/${pid}`]: JSON.stringify(salida),
        [`${base}/marcas/${pid}/ronda`]: true,
      });
      return true;
    }

    if (etapa === 'sellado' && !propias.dc) {
      const ultima = await leer(`${base}/rondas/${orden[n - 1].pid}`);
      if (!ultima) return false;
      const final = JSON.parse(ultima);
      const registro = (await leer(`registro/${idIntercambio}`)) || {};
      const claves = orden.map((p) => ({ pid: p.pid, clave: registro[p.pid]?.clave }));
      const vector = await construirVectorDC(boveda, idIntercambio, final, n, claves);
      await update(ref(db), { [`${base}/dc/${pid}`]: vector, [`${base}/marcas/${pid}/dc`]: true });
      return true;
    }
  } catch (e) {
    if (e instanceof ErrorProtocolo || e instanceof SyntaxError) {
      await escribirAlerta(idIntercambio, pid, e);
      return false;
    }
    if (esPermisoDenegado(e)) return false; // paso ya realizado desde otra pestaña
    throw e;
  }
  return false;
}

/** Descifra localmente a quién le toca regalar. Devuelve el pid destinatario. */
export async function descubrirResultado(idIntercambio, boveda, orden) {
  const base = `sorteo/${idIntercambio}`;
  const n = orden.length;
  const ultima = await leer(`${base}/rondas/${orden[n - 1].pid}`);
  if (!ultima) throw new ErrorProtocolo('pendiente', 'El sorteo todavía no termina.');
  const final = JSON.parse(ultima);
  const dc = (await leer(`${base}/dc`)) || {};
  const vectores = orden.map((p) => dc[p.pid]).filter(Boolean);
  return revelar(boveda, idIntercambio, final, n, vectores);
}
