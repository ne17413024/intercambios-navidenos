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
    enCadena: `cadena/${id}/de`,
    marcas: `sorteo/${id}/marcas`,
    alertas: `sorteo/${id}/alertas`,
  };
  return new Promise((resolve, reject) => {
    const bajas = [];
    let ocupado = false;
    let repetir = false;
    const tick = async () => {
      if (Object.keys(datos).length < 6) return;
      if (ocupado) return void (repetir = true);
      ocupado = true;
      try {
        do {
          repetir = false;
          const estado = { ...datos, ...participacion.etapaCeremonia(datos, boveda.pid) };
          if (estado.etapa === 'alerta') throw new Error(`alerta: ${JSON.stringify(datos.alertas)}`);
          if (estado.etapa === 'listo') {
            const pid = await participacion.descubrirResultado(id, boveda);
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

/**
 * Una visita: abre el enlace privado, hace lo que le toque en este momento y
 * se va (cierra la página). No escucha cambios ni espera a nadie.
 */
async function visita(id, token) {
  const boveda = await participacion.abrirEnlacePrivado(id, token);
  for (let i = 0; i < 6; i++) {
    const [intercambio, participantes, registro, enCadena, marcas, alertas] = await Promise.all(
      [`intercambios/${id}`, `participantes/${id}`, `registro/${id}`, `cadena/${id}/de`, `sorteo/${id}/marcas`, `sorteo/${id}/alertas`]
        .map((r) => intercambios.leer(r)),
    );
    const datos = { intercambio, participantes, registro, enCadena, marcas, alertas };
    const estado = { ...datos, ...participacion.etapaCeremonia(datos, boveda.pid) };
    if (estado.etapa === 'alerta') throw new Error(`alerta: ${JSON.stringify(alertas)}`);
    if (estado.etapa === 'listo') {
      return { yo: boveda.pid, etapa: 'listo', destino: await participacion.descubrirResultado(id, boveda) };
    }
    if (!(await participacion.avanzarCeremonia(id, boveda, estado))) return { yo: boveda.pid, etapa: estado.etapa };
  }
  return { yo: boveda.pid, etapa: 'incompleta' };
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
  visita: ({ id, token }) => visita(id, token),
  liberar: ({ id, pid }) => intercambios.liberarRegistro(id, pid),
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
