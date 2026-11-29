// Datos de quien opera el sitio, para el aviso de privacidad y los términos.
// Vienen de variables de entorno para que cada copia del proyecto publique
// los suyos (ver .env.example). No son secretos: se muestran en el sitio.

// En Vite se usa import.meta.env; en las pruebas de Node, process.env.
const env = import.meta.env ?? globalThis.process?.env ?? {};

export const RESPONSABLE = (env.VITE_RESPONSABLE_NOMBRE || '').trim();
export const CONTACTO = (env.VITE_CONTACTO_EMAIL || '').trim();
// Ciudad y estado (o un domicilio para notificaciones); opcional.
export const DOMICILIO = (env.VITE_RESPONSABLE_DOMICILIO || '').trim();
export const legalConfigurado = Boolean(RESPONSABLE && CONTACTO);

export const ACTUALIZADO = '29 de noviembre de 2026';

/**
 * Versión de los Términos y el Aviso de privacidad. Si cambian de forma
 * importante, súbela: a cada organizador se le pedirá aceptarlos de nuevo.
 */
export const VERSION_TERMINOS = '2026-11-29';
