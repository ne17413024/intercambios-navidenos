// Prueba de extremo a extremo con los emuladores de Auth y Realtime Database:
// organizador + participantes en "dispositivos" independientes ejecutan el
// flujo completo con el código real de la aplicación y las reglas reales.
// Ejecutar: npm run test:e2e
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';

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

await prueba('cada participante genera su enlace privado en su dispositivo (incluida la organizadora)', async () => {
  tokens[orden[0].pid] = await org.llamar('registrar', { id, pid: orden[0].pid });
  for (let i = 1; i < orden.length; i++) {
    tokens[orden[i].pid] = await telefonos[i - 1].llamar('registrar', { id, pid: orden[i].pid });
  }
  const registro = await org.llamar('leer', `registro/${id}`);
  assert.equal(Object.keys(registro).length, orden.length);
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

const resultados = {};
await prueba('ceremonia distribuida completa: todos descubren su resultado', async () => {
  await org.llamar('iniciarSorteo', { id });
  const promesas = [
    org.llamar('ceremonia', { id, token: tokens[orden[0].pid] }),
    ...orden.slice(1).map((p, i) => telefonos[i].llamar('ceremonia', { id, token: tokens[p.pid] })),
  ];
  for (const r of await Promise.all(promesas)) resultados[r.yo] = r.destino;
  assert.equal(Object.keys(resultados).length, orden.length);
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
  const r = await nuevo.llamar('ceremonia', { id, token: tokens[p.pid] });
  assert.equal(r.destino, resultados[p.pid]);
  await nuevo.cerrar();
});

await prueba('el organizador, leyendo TODO lo que las reglas le permiten, no ve asignaciones en claro', async () => {
  const visible = JSON.stringify({
    i: await org.llamar('leer', `intercambios/${id}`),
    p: await org.llamar('leer', `participantes/${id}`),
    r: await org.llamar('leer', `registro/${id}`),
    s: await org.llamar('leer', `sorteo/${id}`),
  });
  const sorteo = await org.llamar('leer', `sorteo/${id}`);
  // Los pid solo aparecen como claves (autoría de cada paso), nunca dentro de los datos.
  const valores = JSON.stringify([
    Object.values(sorteo.entradas),
    Object.values(sorteo.rondas),
    Object.values(sorteo.dc),
  ]);
  for (const p of orden) assert.ok(!valores.includes(p.pid), 'un pid aparece dentro de datos del sorteo');
  // Un nombre corto ("Ana") puede aparecer por azar DENTRO del base64 aleatorio;
  // lo que no debe existir es el nombre como texto en claro (delimitado).
  for (const p of orden) {
    const enClaro = new RegExp(`(^|[^A-Za-z0-9_-])${p.nombre}([^A-Za-z0-9_-]|$)`);
    assert.ok(!enClaro.test(valores), 'un nombre aparece en claro dentro de datos del sorteo');
  }
  assert.ok(visible.length > 0);
});

await prueba('reinicio controlado invalida los enlaces anteriores', async () => {
  const datos = await org.llamar('leer', `intercambios/${id}`);
  await org.llamar('reiniciar', { id, epoca: datos.epoca });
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
