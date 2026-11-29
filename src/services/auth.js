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
import { ref, set, get, update, remove, query, orderByChild, equalTo, serverTimestamp } from 'firebase/database';
import { auth, db } from '../firebase/config.js';
import { eliminarIntercambio } from './intercambios.js';
import { VERSION_TERMINOS } from '../utils/legal.js';

// ---------- Aceptación de Términos y Aviso de privacidad ----------
// Se guarda en usuarios/{uid}/aceptacion = { version, fecha } con la hora del
// servidor. Las reglas exigen que exista para poder crear intercambios.

const aceptacionNueva = () => ({ version: VERSION_TERMINOS, fecha: serverTimestamp() });
const aceptacionLocal = () => ({ version: VERSION_TERMINOS, fecha: Date.now() });

/** true si el perfil aceptó la versión vigente de los términos. */
export const aceptoTerminos = (perfil) => perfil?.aceptacion?.version === VERSION_TERMINOS;

const nombreDeCuenta = (user) => (user.displayName || user.email?.split('@')[0] || 'Organizador').trim().slice(0, 60);

/**
 * El usuario no acepta. Si su cuenta es nueva (sin perfil guardado), se elimina
 * de Firebase Authentication para no conservar ningún dato; si ya existía,
 * solo se cierra la sesión. Devuelve 'eliminada' o 'cerrada'.
 */
export async function rechazarTerminos() {
  const user = auth.currentUser;
  if (!user) return 'cerrada';
  let perfil = null;
  try {
    perfil = await obtenerPerfil(user.uid);
  } catch {
    perfil = undefined; // no se sabe: por seguridad no se borra nada
  }
  if (perfil === null) {
    try {
      await deleteUser(user);
      return 'eliminada';
    } catch {
      /* p. ej. pide un inicio de sesión reciente: solo se cierra la sesión */
    }
  }
  await signOut(auth);
  return 'cerrada';
}

/** Registra que el usuario actual acepta la versión vigente. Devuelve el perfil. */
export async function aceptarTerminos() {
  const user = auth.currentUser;
  let actual = null;
  try {
    actual = await obtenerPerfil(user.uid);
  } catch {
    /* se crea abajo */
  }
  const cambios = { aceptacion: aceptacionNueva() };
  if (!actual) Object.assign(cambios, { nombre: nombreDeCuenta(user), email: user.email || '', creado: serverTimestamp() });
  await update(ref(db, `usuarios/${user.uid}`), cambios);
  return { ...(actual || { nombre: cambios.nombre, email: cambios.email }), aceptacion: aceptacionLocal() };
}

/** Crea la cuenta con correo. Exige aceptar los términos. Devuelve { usuario, perfil }. */
export async function registrarUsuario({ nombre, email, password, aceptaTerminos }) {
  if (!aceptaTerminos) throw new Error('Debes aceptar los Términos de uso y el Aviso de privacidad.');
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(cred.user, { displayName: nombre });
  const perfil = { nombre, email: email.trim() };
  // La cuenta ya existe en este punto: si guardar el perfil falla no se
  // interrumpe el registro; se le volverá a pedir aceptar al entrar al panel.
  try {
    await set(ref(db, `usuarios/${cred.user.uid}`), { ...perfil, creado: serverTimestamp(), aceptacion: aceptacionNueva() });
    perfil.aceptacion = aceptacionLocal();
  } catch {
    /* se reintenta desde la pantalla de aceptación */
  }
  return { usuario: cred.user, perfil };
}

/**
 * Inicio de sesión / registro con Google. Devuelve { usuario, nuevo, perfil }.
 * Si la cuenta es nueva, el perfil (nombre y correo) SOLO se guarda cuando ya
 * aceptó los términos (aceptaTerminos = casilla marcada en el registro). Si
 * entró desde "Iniciar sesión" sin cuenta, no se guarda nada: la pantalla de
 * aceptación lo crea al aceptar, o elimina la cuenta si no acepta.
 */
export async function iniciarConGoogle({ aceptaTerminos = false } = {}) {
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
  if (perfil) {
    if (aceptaTerminos && !aceptoTerminos(perfil)) {
      try {
        await update(ref(db, `usuarios/${user.uid}`), { aceptacion: aceptacionNueva() });
        perfil = { ...perfil, aceptacion: aceptacionLocal() };
      } catch {
        /* se pedirá de nuevo al entrar */
      }
    }
    return { usuario: user, nuevo: false, perfil };
  }
  const nuevo = { nombre: nombreDeCuenta(user), email: user.email || '' };
  if (!aceptaTerminos) return { usuario: user, nuevo: true, perfil: nuevo };
  try {
    // update (no set) para no borrar una aceptación previa si la lectura falló.
    await update(ref(db, `usuarios/${user.uid}`), {
      ...nuevo,
      creado: serverTimestamp(),
      aceptacion: aceptacionNueva(),
    });
    nuevo.aceptacion = aceptacionLocal();
  } catch {
    /* perfil opcional: el nombre también está en displayName */
  }
  return { usuario: user, nuevo: true, perfil: nuevo };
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
  // update para conservar la fecha de creación y la aceptación de los términos.
  await update(ref(db, `usuarios/${user.uid}`), { nombre, email: user.email || '' });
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
