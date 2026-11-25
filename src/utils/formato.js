export function formatearFecha(iso, opciones = { day: 'numeric', month: 'long', year: 'numeric' }) {
  if (!iso) return 'Sin fecha';
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d).toLocaleDateString('es-MX', opciones);
}

export function hoyISO() {
  const h = new Date();
  return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
}

export function diasRestantes(iso) {
  if (!iso) return null;
  const [a, m, d] = iso.split('-').map(Number);
  const objetivo = new Date(a, m - 1, d);
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  return Math.round((objetivo - hoy) / 86400000);
}

const moneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });
export const formatearMonto = (n) => moneda.format(n);

export function textoPresupuesto(min, max) {
  const tMin = typeof min === 'number';
  const tMax = typeof max === 'number';
  if (tMin && tMax) return min === max ? formatearMonto(min) : `${formatearMonto(min)} – ${formatearMonto(max)}`;
  if (tMin) return `Desde ${formatearMonto(min)}`;
  if (tMax) return `Hasta ${formatearMonto(max)}`;
  return null;
}

export const normalizarNombre = (s) => s.trim().replace(/\s+/g, ' ');
export const claveComparacion = (s) =>
  normalizarNombre(s).toLocaleLowerCase('es').normalize('NFD').replace(/[̀-ͯ]/g, '');

export const urlBase = () => window.location.origin;
export const enlaceGeneral = (id) => `${urlBase()}/intercambio/${id}`;
export const enlaceInvitacion = (id, pid) => `${urlBase()}/intercambio/${id}/unirse/${pid}`;
export const enlacePrivado = (id, token) => `${urlBase()}/intercambio/${id}/resultado#${token}`;
export const enlaceWhatsApp = (texto) => `https://wa.me/?text=${encodeURIComponent(texto)}`;
