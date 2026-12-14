// Recuperación por descarte: si todos los que conservan su enlace le dicen al
// organizador a quién le regalan, los nombres que nadie mencionó son los de
// quienes perdieron su enlace. Cualquier reparto de esos nombres en el que
// nadie se toque a sí mismo completa un sorteo válido.

const MAX_FALTAN = 6; // 6! = 720 combinaciones como máximo

/**
 * pids: identificadores de todos los participantes.
 * ayuda: { pidQueRegala: pidQueRecibe } con lo que mandó cada quien.
 */
export function deducirFaltantes(pids, ayuda) {
  const mapa = ayuda || {};
  const enviaron = pids.filter((p) => typeof mapa[p] === 'string' && pids.includes(mapa[p]));
  const faltan = pids.filter((p) => !enviaron.includes(p));

  const veces = {};
  for (const p of enviaron) veces[mapa[p]] = (veces[mapa[p]] || 0) + 1;
  const repetidos = Object.keys(veces).filter((p) => veces[p] > 1);
  const libres = pids.filter((p) => !veces[p]);

  let opciones = [];
  let demasiados = false;
  if (!repetidos.length && faltan.length && faltan.length === libres.length) {
    if (faltan.length > MAX_FALTAN) demasiados = true;
    else opciones = repartos(faltan, libres);
  }
  return { enviaron, faltan, libres, repetidos, opciones, demasiados };
}

/** Todas las formas de repartir `libres` entre `faltan` sin que nadie se toque a sí mismo. */
function repartos(faltan, libres) {
  const out = [];
  const usado = new Array(libres.length).fill(false);
  const actual = {};
  const paso = (i) => {
    if (i === faltan.length) {
      out.push({ ...actual });
      return;
    }
    libres.forEach((r, j) => {
      if (usado[j] || r === faltan[i]) return;
      usado[j] = true;
      actual[faltan[i]] = r;
      paso(i + 1);
      usado[j] = false;
    });
    delete actual[faltan[i]];
  };
  paso(0);
  return out;
}

/** Para cada persona que falta: el nombre que le toca si es el único posible, o null. */
export function asignacionSegura(faltan, opciones) {
  const out = {};
  for (const p of faltan) {
    const posibles = new Set(opciones.map((o) => o[p]));
    out[p] = posibles.size === 1 ? [...posibles][0] : null;
  }
  return out;
}
