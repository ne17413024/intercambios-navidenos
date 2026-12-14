// Flujo del participante. Todo lo sensible (token, clave privada, resultado)
// se genera y se usa SOLO en el navegador del participante.

import { ref, set, get, serverTimestamp } from 'firebase/database';
import { db } from '../firebase/config.js';
import { asegurarSesion } from './auth.js';
import { derivarDeToken, tokenValido } from './cripto.js';
import { crearCredenciales, abrirBoveda, abrirResultado, contexto, ErrorProtocolo } from './protocolo.js';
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
  // 3) Sesión de este dispositivo y 4) clave pública.
  await conReintentos(() => set(ref(db, `sesiones/${idIntercambio}/${pid}/${user.uid}`), cred.credencial));
  await conReintentos(() =>
    set(ref(db, `registro/${idIntercambio}/${pid}`), { ...cred.publico, fecha: serverTimestamp() }),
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
  if (registro.clave !== boveda.publica) {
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

// ---------- Resultado ----------

/**
 * Descifra localmente a quién le toca regalar. `cifrado` es el resultado propio
 * (sorteo/ID/resultados/PID). Devuelve el pid destinatario.
 */
export function descubrirResultado(idIntercambio, boveda, cifrado) {
  if (!cifrado) throw new ErrorProtocolo('pendiente', 'El sorteo aún no se ha realizado.');
  return abrirResultado(boveda, contexto(idIntercambio, boveda.epoca), cifrado);
}

// ---------- Ayuda al organizador ----------

/**
 * Le dice al organizador a quién le regala este participante, para que pueda
 * deducir por descarte el resultado de quien perdió su enlace. Solo lo hace si
 * el participante lo pide; solo el organizador puede leerlo.
 */
export async function enviarAyuda(idIntercambio, pid, pidDestino) {
  await set(ref(db, `ayuda/${idIntercambio}/${pid}`), pidDestino);
}

export async function retirarAyuda(idIntercambio, pid) {
  await set(ref(db, `ayuda/${idIntercambio}/${pid}`), null);
}
