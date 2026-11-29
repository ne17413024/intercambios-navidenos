// Un "dispositivo" simulado: hilo independiente con su propia instancia de
// Firebase (su propia sesión), que ejecuta el código REAL de los servicios.
import { parentPort } from 'node:worker_threads';

const { registrarUsuario, iniciarSesion, cerrarSesion, eliminarCuenta } = await import('../src/services/auth.js');
const intercambios = await import('../src/services/intercambios.js');
const participacion = await import('../src/services/participacion.js');

async function ceremonia(id, token) {
  const boveda = await participacion.abrirEnlacePrivado(id, token);
  const datos = {};
  const rutas = {
    intercambio: `intercambios/${id}`,
    participantes: `participantes/${id}`,
    registro: `registro/${id}`,
    marcas: `sorteo/${id}/marcas`,
    alertas: `sorteo/${id}/alertas`,
  };
  return new Promise((resolve, reject) => {
    const bajas = [];
    let ocupado = false;
    let repetir = false;
    const tick = async () => {
      if (Object.keys(datos).length < 5) return;
      if (ocupado) return void (repetir = true);
      ocupado = true;
      try {
        do {
          repetir = false;
          const estado = { ...datos, ...participacion.etapaCeremonia(datos, boveda.pid) };
          if (estado.etapa === 'alerta') throw new Error(`alerta: ${JSON.stringify(datos.alertas)}`);
          if (estado.etapa === 'listo') {
            const pid = await participacion.descubrirResultado(id, boveda, estado.orden);
            bajas.forEach((b) => b());
            return resolve({ yo: boveda.pid, destino: pid });
          }
          await participacion.avanzarCeremonia(id, boveda, estado);
        } while (repetir);
      } catch (e) {
        bajas.forEach((b) => b());
        reject(e);
      } finally {
        ocupado = false;
      }
    };
    for (const [k, ruta] of Object.entries(rutas)) {
      bajas.push(
        intercambios.escuchar(ruta, (v) => {
          datos[k] = v;
          tick();
        }, reject),
      );
    }
  });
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
  ceremonia: ({ id, token }) => ceremonia(id, token),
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
