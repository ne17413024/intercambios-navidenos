// Un "dispositivo" simulado: hilo independiente con su propia instancia de
// Firebase (su propia sesión), que ejecuta el código REAL de los servicios.
import { parentPort } from 'node:worker_threads';

const { registrarUsuario, iniciarSesion, cerrarSesion, eliminarCuenta } = await import('../src/services/auth.js');
const intercambios = await import('../src/services/intercambios.js');
const participacion = await import('../src/services/participacion.js');

/** Abre el enlace privado y, si el sorteo ya existe, descifra el resultado. */
async function ver(id, token) {
  const boveda = await participacion.abrirEnlacePrivado(id, token);
  const cifrado = await intercambios.leer(`sorteo/${id}/resultados/${boveda.pid}`);
  if (!cifrado) return { yo: boveda.pid, destino: null };
  return { yo: boveda.pid, destino: await participacion.descubrirResultado(id, boveda, cifrado) };
}

const acciones = {
  async crearCuenta({ nombre, email, password }) {
    const { usuario } = await registrarUsuario({ nombre, email, password, aceptaTerminos: true });
    return usuario.uid;
  },
  async login({ email, password }) {
    const c = await iniciarSesion(email, password);
    return c.user.uid;
  },
  logout: () => cerrarSesion(),
  eliminarCuenta: ({ password }) => eliminarCuenta({ password }),
  crearIntercambio: (form) => intercambios.crearIntercambio(form),
  leer: (ruta) => intercambios.leer(ruta),
  async intentarLeer(ruta) {
    try {
      await intercambios.leer(ruta);
      return 'permitido';
    } catch {
      return 'denegado';
    }
  },
  iniciarSorteo: ({ id }) => intercambios.iniciarSorteo(id),
  reiniciar: ({ id, epoca }) => intercambios.reiniciarSorteo(id, epoca),
  eliminar: ({ id }) => intercambios.eliminarIntercambio(id),
  registrar: ({ id, pid }) => participacion.registrarParticipante(id, pid),
  ver: ({ id, token }) => ver(id, token),
  liberar: ({ id, pid }) => intercambios.liberarRegistro(id, pid),
  async ayudar({ id, token }) {
    const { yo, destino } = await ver(id, token);
    await participacion.enviarAyuda(id, yo, destino);
    return yo;
  },
  async abrir({ id, token }) {
    const b = await participacion.abrirEnlacePrivado(id, token);
    return b.pid;
  },
};

parentPort.on('message', async ({ n, accion, args }) => {
  try {
    parentPort.postMessage({ n, ok: true, valor: await acciones[accion](args) });
  } catch (e) {
    parentPort.postMessage({ n, ok: false, error: `${e.codigo || e.code || ''} ${e.message}` });
  }
});
parentPort.postMessage({ listo: true });
