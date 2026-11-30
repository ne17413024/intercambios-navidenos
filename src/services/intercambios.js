// Operaciones del organizador sobre Realtime Database.
// Nada en este archivo lee ni puede leer asignaciones: el organizador solo ve
// nombres, el estado de registro y marcadores de progreso del sorteo.

import {
  ref,
  set,
  get,
  update,
  onValue,
  query,
  orderByChild,
  equalTo,
  serverTimestamp,
} from 'firebase/database';
import { db, auth } from '../firebase/config.js';
import { idAleatorio } from '../utils/aleatorio.js';
import { aMapaEnlaces } from '../utils/enlaces.js';

/** Nodos que dependen de un intercambio (se borran al eliminar o reiniciar). */
const nodosCeremonia = (id) => ({
  [`registro/${id}`]: null,
  [`secretos/${id}`]: null,
  [`sesiones/${id}`]: null,
  [`bovedas/${id}`]: null,
  [`cadena/${id}`]: null,
  [`sorteo/${id}`]: null,
});

function datosIntercambio({ nombre, descripcion, fecha, presupuestoMin, presupuestoMax, ideas }) {
  const datos = { nombre: nombre.trim(), fecha };
  datos.descripcion = descripcion?.trim() ? descripcion.trim() : null;
  datos.presupuestoMin = typeof presupuestoMin === 'number' ? presupuestoMin : null;
  datos.presupuestoMax = typeof presupuestoMax === 'number' ? presupuestoMax : null;
  datos.ideas = aMapaEnlaces(ideas);
  return datos;
}

/** participantes: [{ pid?, nombre }] → { pid: { nombre, orden } } */
function mapaParticipantes(lista) {
  const out = {};
  lista.forEach((p, i) => {
    out[p.pid || idAleatorio(16)] = { nombre: p.nombre.trim(), orden: i };
  });
  return out;
}

export async function crearIntercambio(formulario) {
  const uid = auth.currentUser.uid;
  const id = idAleatorio(20);
  const datos = datosIntercambio(formulario);
  for (const k of Object.keys(datos)) if (datos[k] === null) delete datos[k];
  await set(ref(db, `intercambios/${id}`), {
    ...datos,
    owner: uid,
    estado: 'preparacion',
    epoca: 1,
    creado: serverTimestamp(),
    actualizado: serverTimestamp(),
  });
  // Se escribe después: las reglas exigen que el intercambio ya exista.
  await set(ref(db, `participantes/${id}`), mapaParticipantes(formulario.participantes));
  return id;
}

export async function actualizarIntercambio(id, formulario, { editarParticipantes, eliminados = [] }) {
  const cambios = {};
  const datos = datosIntercambio(formulario);
  for (const [k, v] of Object.entries(datos)) cambios[`intercambios/${id}/${k}`] = v;
  cambios[`intercambios/${id}/actualizado`] = serverTimestamp();
  await update(ref(db), cambios);
  if (editarParticipantes) {
    const limpieza = {};
    // Si se elimina a alguien que ya se había registrado, se libera su registro.
    // Si ya había barajado, su cifrado está mezclado con los de los demás y no
    // se puede quitar solo: se vacía la cadena y los demás vuelven a barajar.
    const enCadena = eliminados.length ? (await leer(`cadena/${id}/de`)) || {} : {};
    if (eliminados.some((pid) => enCadena[pid] !== undefined)) limpieza[`cadena/${id}`] = null;
    for (const pid of eliminados) {
      limpieza[`registro/${id}/${pid}`] = null;
      limpieza[`secretos/${id}/${pid}`] = null;
      limpieza[`sesiones/${id}/${pid}`] = null;
      limpieza[`deseos/${id}/${pid}`] = null;
    }
    if (Object.keys(limpieza).length) await update(ref(db), limpieza);
    await set(ref(db, `participantes/${id}`), mapaParticipantes(formulario.participantes));
  }
}

export async function eliminarIntercambio(id) {
  await update(ref(db), {
    ...nodosCeremonia(id),
    [`deseos/${id}`]: null,
    [`participantes/${id}`]: null,
    [`intercambios/${id}`]: null,
  });
}

/** Cierra la inscripción y abre la ceremonia de sorteo. */
export async function iniciarSorteo(id) {
  await update(ref(db, `intercambios/${id}`), { estado: 'sorteo', actualizado: serverTimestamp() });
}

/**
 * Reinicio controlado: incrementa la época y borra todo el material criptográfico.
 * Los enlaces privados anteriores dejan de funcionar porque sus bóvedas,
 * credenciales y sesiones desaparecen y la época ya no coincide.
 */
export async function reiniciarSorteo(id, epocaActual) {
  await update(ref(db), {
    ...nodosCeremonia(id),
    [`intercambios/${id}/estado`]: 'preparacion',
    [`intercambios/${id}/epoca`]: epocaActual + 1,
    [`intercambios/${id}/actualizado`]: serverTimestamp(),
  });
}

/**
 * Libera el registro de un participante (p. ej. si alguien se registró por
 * error). Vacía la cadena de mezcla: su cifrado ya estaba barajado con los de
 * los demás, que vuelven a barajar solos al abrir su enlace.
 */
export async function liberarRegistro(id, pid) {
  const enCadena = (await leer(`cadena/${id}/de/${pid}`)) !== null;
  await update(ref(db), {
    ...(enCadena ? { [`cadena/${id}`]: null } : {}),
    [`registro/${id}/${pid}`]: null,
    [`secretos/${id}/${pid}`]: null,
    [`sesiones/${id}/${pid}`]: null,
    [`deseos/${id}/${pid}`]: null,
  });
}

// ---------- Lecturas en tiempo real ----------

export function escucharMisIntercambios(uid, callback, onError) {
  const q = query(ref(db, 'intercambios'), orderByChild('owner'), equalTo(uid));
  return onValue(
    q,
    (snap) => {
      const lista = [];
      snap.forEach((hijo) => {
        lista.push({ id: hijo.key, ...hijo.val() });
      });
      callback(lista);
    },
    onError,
  );
}

export function escuchar(ruta, callback, onError) {
  return onValue(ref(db, ruta), (snap) => callback(snap.exists() ? snap.val() : null), onError);
}

export async function leer(ruta) {
  const snap = await get(ref(db, ruta));
  return snap.exists() ? snap.val() : null;
}
