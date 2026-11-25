// Traducción de errores de Firebase a mensajes en español.
// Nunca se incluyen datos sensibles (tokens, claves, asignaciones) en los mensajes.

const MENSAJES = {
  'auth/email-already-in-use': 'Ya existe una cuenta con este correo.',
  'auth/invalid-email': 'El correo electrónico no es válido.',
  'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
  'auth/missing-password': 'Escribe tu contraseña.',
  'auth/user-not-found': 'Correo o contraseña incorrectos.',
  'auth/wrong-password': 'Correo o contraseña incorrectos.',
  'auth/invalid-credential': 'Correo o contraseña incorrectos.',
  'auth/invalid-login-credentials': 'Correo o contraseña incorrectos.',
  'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.',
  'auth/network-request-failed': 'No hay conexión. Revisa tu internet.',
  'auth/user-disabled': 'Esta cuenta está deshabilitada.',
  'auth/operation-not-allowed': 'Este método de acceso no está habilitado en Firebase.',
  'auth/admin-restricted-operation': 'El acceso anónimo no está habilitado en Firebase.',
  'auth/missing-email': 'Escribe tu correo electrónico.',
  'auth/configuration-not-found': 'Authentication no está configurado en Firebase (habilita Correo/contraseña y Anónimo).',
  'auth/invalid-api-key': 'La configuración de Firebase es inválida: revisa las variables VITE_FIREBASE_*.',
  'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'La configuración de Firebase es inválida: revisa las variables VITE_FIREBASE_*.',
  'auth/unauthorized-domain': 'Este dominio no está autorizado en Firebase Authentication.',
  'auth/unauthorized-continue-uri': 'Este dominio no está autorizado en Firebase Authentication.',
  'auth/popup-blocked': 'Tu navegador bloqueó la ventana de Google. Permite las ventanas emergentes e inténtalo de nuevo.',
  'auth/account-exists-with-different-credential': 'Ya existe una cuenta con este correo. Entra con tu correo y contraseña.',
  'auth/operation-not-supported-in-this-environment': 'Este navegador no permite iniciar sesión con Google. Prueba con otro navegador.',
  'auth/web-storage-unsupported': 'Activa las cookies de tu navegador para iniciar sesión con Google.',
  'auth/user-mismatch': 'Elegiste una cuenta de Google distinta. Usa la misma con la que entraste.',
  'auth/requires-recent-login': 'Por seguridad, cierra sesión, vuelve a entrar e inténtalo de nuevo.',
  PERMISSION_DENIED: 'No tienes permiso para realizar esta acción.',
  'permission-denied': 'No tienes permiso para realizar esta acción.',
  NETWORK_ERROR: 'No hay conexión. Revisa tu internet.',
};

export function mensajeError(error, porDefecto = 'Ocurrió un error inesperado. Inténtalo de nuevo.') {
  if (!error) return porDefecto;
  const codigo = error.code || '';
  if (MENSAJES[codigo]) return MENSAJES[codigo];
  if (/permission[_ ]denied/i.test(error.message || '')) return MENSAJES.PERMISSION_DENIED;
  if (error.codigo && error.message) return error.message; // ErrorProtocolo: mensaje ya seguro
  // Para errores desconocidos se muestra solo el código (nunca datos sensibles)
  // para poder diagnosticar problemas de configuración.
  return codigo ? `${porDefecto} (${codigo})` : porDefecto;
}

export const esPermisoDenegado = (e) => /permission[_ -]denied/i.test(`${e?.code || ''} ${e?.message || ''}`);
