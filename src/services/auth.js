import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  updateProfile,
  signInAnonymously,
  GoogleAuthProvider,
  signInWithPopup,
  EmailAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  deleteUser,
} from 'firebase/auth';
import { ref, set, get, remove, query, orderByChild, equalTo, serverTimestamp } from 'firebase/database';
import { auth, db } from '../firebase/config.js';
import { eliminarIntercambio } from './intercambios.js';

export async function registrarUsuario({ nombre, email, password }) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(cred.user, { displayName: nombre });
  // La cuenta ya existe en este punto: si guardar el perfil falla (p. ej. reglas
  // aún no publicadas) no se interrumpe el registro; el nombre ya está en displayName.
  try {
    await set(ref(db, `usuarios/${cred.user.uid}`), { nombre, email: email.trim(), creado: serverTimestamp() });
  } catch {
    /* perfil opcional */
  }
  return cred.user;
}

/**
 * Inicio de sesión / registro con Google. La primera vez crea el perfil con el
 * nombre de la cuenta de Google. Devuelve { usuario, nuevo, nombre }.
 */
export async function iniciarConGoogle() {
  const proveedor = new GoogleAuthProvider();
  proveedor.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, proveedor);
  const user = cred.user;
  let perfil = null;
  try {
    perfil = await obtenerPerfil(user.uid);
  } catch {
    /* sin perfil legible: se intenta crear */
  }
  if (perfil) return { usuario: user, nuevo: false, nombre: perfil.nombre };
  const nombre = (user.displayName || user.email?.split('@')[0] || 'Organizador').trim().slice(0, 60);
  try {
    await set(ref(db, `usuarios/${user.uid}`), { nombre, email: user.email || '', creado: serverTimestamp() });
  } catch {
    /* perfil opcional: el nombre también está en displayName */
  }
  return { usuario: user, nuevo: true, nombre };
}

/** Indica si la cuenta tiene contraseña propia (no solo Google). */
export const tieneContrasena = (user) => Boolean(user?.providerData?.some((p) => p.providerId === 'password'));

/**
 * Elimina definitivamente la cuenta (derecho de cancelación):
 *  1. Confirma la identidad (contraseña o ventana de Google). Se hace PRIMERO
 *     para no borrar datos si después Firebase rechazara borrar la cuenta.
 *  2. Elimina todos los intercambios creados por el usuario (con sus
 *     participantes, enlaces y sorteos) y su perfil.
 *  3. Elimina la cuenta de Firebase Authentication.
 */
export async function eliminarCuenta({ password } = {}) {
  const user = auth.currentUser;
  if (!user || user.isAnonymous) throw Object.assign(new Error('Sin sesión'), { paso: 'sesión' });

  // Cada error se etiqueta con el paso en que ocurrió para poder diagnosticarlo.
  const paso = async (nombre, fn) => {
    try {
      return await fn();
    } catch (e) {
      if (e && typeof e === 'object') e.paso = nombre;
      throw e;
    }
  };

  if (tieneContrasena(user)) {
    await paso('confirmar contraseña', () =>
      reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password || '')),
    );
  } else {
    const proveedor = new GoogleAuthProvider();
    proveedor.setCustomParameters({ prompt: 'select_account' });
    await paso('confirmar con Google', () => reauthenticateWithPopup(user, proveedor));
  }

  const snap = await paso('buscar intercambios', () =>
    get(query(ref(db, 'intercambios'), orderByChild('owner'), equalTo(user.uid))),
  );
  const ids = [];
  snap.forEach((hijo) => {
    ids.push(hijo.key);
  });
  for (const id of ids) await paso('borrar intercambios', () => eliminarIntercambio(id));
  await paso('borrar perfil', () => remove(ref(db, `usuarios/${user.uid}`)));

  await paso('borrar cuenta', () => deleteUser(user));
  return ids.length;
}

/** Actualiza el nombre visible del organizador (cuenta y perfil). */
export async function actualizarNombre(nombre) {
  const user = auth.currentUser;
  await updateProfile(user, { displayName: nombre });
  await set(ref(db, `usuarios/${user.uid}`), { nombre, email: user.email || '', creado: serverTimestamp() });
}

export const iniciarSesion =(email, password) => signInWithEmailAndPassword(auth, email.trim(), password);

export const cerrarSesion = () => signOut(auth);

export const recuperarPassword = (email) =>
  sendPasswordResetEmail(auth, email.trim(), { url: `${window.location.origin}/iniciar-sesion` });

export async function obtenerPerfil(uid) {
  const snap = await get(ref(db, `usuarios/${uid}`));
  return snap.exists() ? snap.val() : null;
}

/**
 * Los participantes no necesitan cuenta: se usa una sesión anónima de Firebase
 * solo para que las reglas puedan verificar quién escribe cada paso del sorteo.
 */
let sesionEnCurso = null;
export function asegurarSesion() {
  // Una sola promesa compartida: si se llamara dos veces en paralelo (p. ej. el
  // doble efecto de React StrictMode) se crearían dos usuarios anónimos y la
  // conexión a la base de datos podría quedar con el token del primero.
  if (!sesionEnCurso) {
    sesionEnCurso = (async () => {
      await auth.authStateReady();
      if (auth.currentUser) return auth.currentUser;
      const cred = await signInAnonymously(auth);
      return cred.user;
    })().finally(() => {
      sesionEnCurso = null;
    });
  }
  return sesionEnCurso;
}
