// Prueba de extremo a extremo con los emuladores de Auth y Realtime Database:
// organizador + participantes en "dispositivos" independientes ejecutan el
// flujo completo con el código real de la aplicación y las reglas reales.
// Ejecutar: npm run test:e2e
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { deducirFaltantes } from '../src/utils/recuperacion.js';

const ENV = {
  VITE_USAR_EMULADORES: 'true',
  VITE_FIREBASE_API_KEY: 'demo-api-key',
  VITE_FIREBASE_PROJECT_ID: 'demo-intercambios',
  VITE_FIREBASE_AUTH_DOMAIN: 'demo-intercambios.firebaseapp.com',
  VITE_FIREBASE_DATABASE_URL: 'https://demo-intercambios-default-rtdb.firebaseio.com',
};

function dispositivo() {
  const w = new Worker(new URL('./e2e-dispositivo.mjs', import.meta.url), { env: { ...process.env, ...ENV } });
  let n = 0;
  const pendientes = new Map();
  const listo = new Promise((r) => w.once('message', r));
  w.on('message', (m) => {
    if (m.n === undefined) return;
    const p = pendientes.get(m.n);
    pendientes.delete(m.n);
    m.ok ? p.resolve(m.valor) : p.reject(new Error(m.error));
  });
  const llamar = async (accion, args) => {
    await listo;
    return new Promise((resolve, reject) => {
      pendientes.set(++n, { resolve, reject });
      w.postMessage({ n, accion, args });
    });
  };
  return { llamar, cerrar: () => w.terminate() };
}

let fallos = 0;
async function prueba(nombre, fn) {
  try {
    await fn();
    console.log(`  ✔ ${nombre}`);
  } catch (e) {
    fallos++;
    console.log(`  ✘ ${nombre}\n    ${e.message}`);
  }
}

console.log('Flujo completo (emuladores)');
const NOMBRES = ['Organizadora', 'Ana', 'Beto', 'Carla', 'Diego'];
const org = dispositivo();
const otroUsuario = dispositivo();
const telefonos = NOMBRES.slice(1).map(() => dispositivo());
const sufijo = Date.now();
let id;
let orden;
const tokens = {};
const resultados = {};

await prueba('registro e inicio de sesión del organizador', async () => {
  const email = `org${sufijo}@prueba.com`;
  const uid = await org.llamar('crearCuenta', { nombre: 'Organizadora', email, password: 'secreto123' });
  await org.llamar('logout');
  assert.equal(await org.llamar('login', { email, password: 'secreto123' }), uid);
  await assert.rejects(org.llamar('login', { email, password: 'incorrecta' }));
  assert.equal(await org.llamar('login', { email, password: 'secreto123' }), uid);
});

await prueba('crear intercambio con participantes', async () => {
  id = await org.llamar('crearIntercambio', {
    nombre: 'Navidad de prueba',
    descripcion: 'Cena en casa',
    fecha: '2026-12-24',
    presupuestoMin: 200,
    presupuestoMax: 400,
    participantes: NOMBRES.map((nombre) => ({ nombre })),
  });
  const parts = await org.llamar('leer', `participantes/${id}`);
  orden = Object.entries(parts).sort((a, b) => a[1].orden - b[1].orden).map(([pid, p]) => ({ pid, nombre: p.nombre }));
  assert.equal(orden.length, NOMBRES.length);
});

await prueba('otro usuario no puede ver los intercambios del organizador en su panel', async () => {
  await otroUsuario.llamar('crearCuenta', { nombre: 'Otro', email: `otro${sufijo}@prueba.com`, password: 'secreto123' });
  assert.equal(await otroUsuario.llamar('intentarLeer', 'intercambios'), 'denegado');
});

const dispositivoDe = (i) => (i === 0 ? org : telefonos[i - 1]);

await prueba('no se puede iniciar el sorteo si falta alguien por registrarse', async () => {
  await org.llamar('registrar', { id, pid: orden[0].pid }).then((t) => (tokens[orden[0].pid] = t));
  await assert.rejects(org.llamar('iniciarSorteo', { id }), /pendiente/);
  assert.equal((await org.llamar('leer', `intercambios/${id}`)).estado, 'preparacion');
});

await prueba('todos se registran A LA VEZ, cada quien desde su teléfono', async () => {
  const resto = orden.slice(1);
  const t = await Promise.all(resto.map((p, i) => dispositivoDe(i + 1).llamar('registrar', { id, pid: p.pid })));
  resto.forEach((p, i) => (tokens[p.pid] = t[i]));
  const registro = await org.llamar('leer', `registro/${id}`);
  assert.equal(Object.keys(registro).length, orden.length);
});

await prueba('antes de iniciar, el enlace privado abre pero aún no hay resultado', async () => {
  const r = await telefonos[0].llamar('ver', { id, token: tokens[orden[1].pid] });
  assert.equal(r.yo, orden[1].pid);
  assert.equal(r.destino, null);
});

await prueba('liberar a alguien invalida su enlace y puede registrarse de nuevo', async () => {
  const p = orden[2];
  await org.llamar('liberar', { id, pid: p.pid });
  await assert.rejects(telefonos[1].llamar('abrir', { id, token: tokens[p.pid] }), /invalido/);
  tokens[p.pid] = await telefonos[1].llamar('registrar', { id, pid: p.pid });
  assert.equal(await telefonos[1].llamar('abrir', { id, token: tokens[p.pid] }), p.pid);
});

await prueba('un nombre ya registrado no puede reclamarse de nuevo', async () => {
  await assert.rejects(telefonos[0].llamar('registrar', { id, pid: orden[2].pid }), /reclamado/);
});

await prueba('el organizador no puede leer credenciales, sesiones ni listar bóvedas', async () => {
  assert.equal(await org.llamar('intentarLeer', `secretos/${id}`), 'denegado');
  assert.equal(await org.llamar('intentarLeer', `sesiones/${id}`), 'denegado');
  assert.equal(await org.llamar('intentarLeer', `bovedas/${id}`), 'denegado');
});

await prueba('un enlace con token falso o alterado no funciona', async () => {
  await assert.rejects(telefonos[0].llamar('abrir', { id, token: 'x'.repeat(43) }), /invalido/);
  await assert.rejects(telefonos[0].llamar('abrir', { id, token: 'corto' }), /token/);
});

await prueba('al iniciar, cada quien ve su resultado de inmediato aunque los demás no hayan abierto nada', async () => {
  await org.llamar('iniciarSorteo', { id });
  assert.equal((await org.llamar('leer', `intercambios/${id}`)).estado, 'sorteo');
  // Una sola visita por persona, en orden aleatorio y sin que nadie más esté conectado.
  const mezclados = orden.map((_, k) => k).map((k) => [Math.random(), k]).sort((x, y) => x[0] - y[0]).map(([, k]) => k);
  for (const i of mezclados) {
    const r = await dispositivoDe(i).llamar('ver', { id, token: tokens[orden[i].pid] });
    assert.ok(r.destino, `${orden[i].nombre} no vio su resultado en su primera visita`);
    resultados[r.yo] = r.destino;
  }
});

await prueba('no se puede volver a sortear ni sobrescribir resultados', async () => {
  await assert.rejects(org.llamar('iniciarSorteo', { id }), /iniciado/);
});

await prueba('eliminar cuenta: contraseña incorrecta no borra nada; la correcta borra cuenta, perfil e intercambios', async () => {
  const d = dispositivo();
  const email = `borrar${sufijo}@prueba.com`;
  await d.llamar('crearCuenta', { nombre: 'Temporal', email, password: 'secreto123' });
  const ids = [];
  for (const nombre of ['Uno', 'Dos']) {
    ids.push(
      await d.llamar('crearIntercambio', {
        nombre, descripcion: '', fecha: '2026-12-24', presupuestoMin: null, presupuestoMax: null,
        participantes: [{ nombre: 'A' }, { nombre: 'B' }],
      }),
    );
  }
  await assert.rejects(d.llamar('eliminarCuenta', { password: 'incorrecta' }));
  assert.ok(await d.llamar('leer', `intercambios/${ids[0]}`), 'se borró un intercambio pese a la contraseña incorrecta');
  assert.equal(await d.llamar('eliminarCuenta', { password: 'secreto123' }), 2);
  await assert.rejects(d.llamar('login', { email, password: 'secreto123' }));
  const verificador = dispositivo();
  await verificador.llamar('crearCuenta', { nombre: 'Verificador', email: `verif${sufijo}@prueba.com`, password: 'secreto123' });
  for (const id of ids) {
    assert.equal(await verificador.llamar('leer', `intercambios/${id}`), null);
    assert.equal(await verificador.llamar('leer', `participantes/${id}`), null);
  }
  await d.cerrar();
  await verificador.cerrar();
});

await prueba('sin autoasignaciones y cada quien recibe exactamente un regalo', () => {
  const destinos = new Set();
  for (const p of orden) {
    assert.ok(resultados[p.pid], `${p.nombre} sin resultado`);
    assert.notEqual(resultados[p.pid], p.pid, `${p.nombre} se regala a sí mismo`);
    destinos.add(resultados[p.pid]);
  }
  assert.equal(destinos.size, orden.length);
});

await prueba('el enlace privado funciona desde otro dispositivo y da el mismo resultado', async () => {
  const nuevo = dispositivo();
  const p = orden[3];
  const r = await nuevo.llamar('ver', { id, token: tokens[p.pid] });
  assert.equal(r.destino, resultados[p.pid]);
  await nuevo.cerrar();
});

await prueba('recuperación: si alguien pierde su enlace, el organizador deduce su resultado con la ayuda de los demás', async () => {
  const perdido = orden[2];
  for (let i = 0; i < orden.length; i++) {
    if (orden[i].pid === perdido.pid) continue;
    await dispositivoDe(i).llamar('ayudar', { id, token: tokens[orden[i].pid] });
  }
  assert.equal(await telefonos[0].llamar('intentarLeer', `ayuda/${id}`), 'denegado'); // solo el organizador
  const ayuda = await org.llamar('leer', `ayuda/${id}`);
  const r = deducirFaltantes(orden.map((p) => p.pid), ayuda);
  assert.deepEqual(r.faltan, [perdido.pid]);
  assert.equal(r.opciones.length, 1);
  assert.equal(r.opciones[0][perdido.pid], resultados[perdido.pid]);
});

await prueba('lo que se guarda del sorteo son solo resultados cifrados, sin nombres ni pid en claro', async () => {
  const sorteo = await org.llamar('leer', `sorteo/${id}`);
  // Los pid solo aparecen como claves de cada resultado, nunca dentro de los cifrados.
  const valores = JSON.stringify(Object.values(sorteo.resultados));
  assert.equal(Object.keys(sorteo.resultados).length, orden.length);
  for (const p of orden) assert.ok(!valores.includes(p.pid), 'un pid aparece dentro de datos del sorteo');
  // Un nombre corto ("Ana") puede aparecer por azar DENTRO del base64 aleatorio;
  // lo que no debe existir es el nombre como texto en claro (delimitado).
  for (const p of orden) {
    const enClaro = new RegExp(`(^|[^A-Za-z0-9_-])${p.nombre}([^A-Za-z0-9_-]|$)`);
    assert.ok(!enClaro.test(valores), 'un nombre aparece en claro dentro de datos del sorteo');
  }
});

await prueba('reinicio controlado invalida los enlaces anteriores', async () => {
  const datos = await org.llamar('leer', `intercambios/${id}`);
  await org.llamar('reiniciar', { id, epoca: datos.epoca });
  assert.equal(await org.llamar('leer', `ayuda/${id}`), null); // la ayuda se borra al reiniciar
  await assert.rejects(telefonos[0].llamar('abrir', { id, token: tokens[orden[1].pid] }), /invalido/);
});

await prueba('eliminar el intercambio borra todos sus datos', async () => {
  await org.llamar('eliminar', { id });
  assert.equal(await org.llamar('leer', `intercambios/${id}`), null);
  assert.equal(await org.llamar('leer', `participantes/${id}`), null);
});

await Promise.all([org, otroUsuario, ...telefonos].map((d) => d.cerrar()));
console.log(fallos ? `\n${fallos} prueba(s) fallaron` : '\nTodo el flujo de extremo a extremo pasó');
process.exit(fallos ? 1 : 0);
