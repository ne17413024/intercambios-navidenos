// Datos de quien opera el sitio, para el aviso de privacidad y los términos.
// Vienen de variables de entorno para que cada copia del proyecto publique
// los suyos (ver .env.example). No son secretos: se muestran en el sitio.

export const RESPONSABLE = (import.meta.env.VITE_RESPONSABLE_NOMBRE || '').trim();
export const CONTACTO = (import.meta.env.VITE_CONTACTO_EMAIL || '').trim();
// Ciudad y estado (o un domicilio para notificaciones); opcional.
export const DOMICILIO = (import.meta.env.VITE_RESPONSABLE_DOMICILIO || '').trim();
export const legalConfigurado = Boolean(RESPONSABLE && CONTACTO);

export const ACTUALIZADO = '29 de noviembre de 2026';
