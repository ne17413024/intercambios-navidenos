// Enlaces de productos (ideas de regalo y listas de deseos). Son opcionales y
// públicos para quien conozca el intercambio, igual que los nombres.
// Formato guardado: { e0: { url, nota? }, e1: … } (las reglas aceptan e0…e7).

export const MAX_ENLACES = 8;
export const MAX_URL = 500;
export const MAX_NOTA = 80;

/** Devuelve la URL limpia (solo http/https) o null si no es válida. */
export function normalizarUrl(texto) {
  let t = (texto || '').trim();
  if (!t) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) t = `https://${t}`;
  let url;
  try {
    url = new URL(t);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (!url.hostname.includes('.') || url.username || url.password) return null;
  const limpia = url.href;
  if (limpia.length > MAX_URL || /\s/.test(limpia)) return null;
  return limpia;
}

/** Nombre corto del sitio para mostrar (ej. "amazon.com.mx"). */
export function sitioDe(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Error de un enlace capturado (o null si es válido). */
export function errorEnlace({ url, nota }) {
  if (!normalizarUrl(url)) return 'Pega un enlace válido (empieza con https://).';
  if ((nota || '').trim().length > MAX_NOTA) return `La nota admite máximo ${MAX_NOTA} caracteres.`;
  return null;
}

/** [{ url, nota }] → { e0: { url, nota? } } o null si está vacía. */
export function aMapaEnlaces(lista) {
  const out = {};
  (lista || []).slice(0, MAX_ENLACES).forEach((e, i) => {
    const url = normalizarUrl(e.url);
    if (!url) return;
    const nota = (e.nota || '').trim().replace(/\s+/g, ' ');
    out[`e${i}`] = nota ? { url, nota } : { url };
  });
  return Object.keys(out).length ? out : null;
}

/** { e0: {…} } → [{ url, nota }] en orden, descartando lo que no sea http(s). */
export function aListaEnlaces(mapa) {
  if (!mapa || typeof mapa !== 'object') return [];
  return Object.keys(mapa)
    .filter((k) => /^e[0-9]$/.test(k))
    .sort()
    .map((k) => mapa[k])
    .filter((e) => e && typeof e.url === 'string' && normalizarUrl(e.url) === e.url)
    .map((e) => ({ url: e.url, nota: typeof e.nota === 'string' ? e.nota : '' }));
}
