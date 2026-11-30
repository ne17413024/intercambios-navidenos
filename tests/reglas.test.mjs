// Pruebas de las reglas de Realtime Database contra el emulador.
// Ejecutar: npm run test:reglas   (requiere Java 11+)
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';

const env = await initializeTestEnvironment({
  projectId: 'demo-intercambios',
  database: { rules: readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8'), host: '127.0.0.1', port: 9000 },
});

const owner = env.authenticatedContext('dueno', { firebase: { sign_in_provider: 'password' } }).database();
const intruso = env.authenticatedContext('intruso', { firebase: { sign_in_provider: 'password' } }).database();
const ana = env.authenticatedContext('anonAna', { firebase: { sign_in_provider: 'anonymous' } }).database();
const anaOtroDispositivo = env.authenticatedContext('anonAna2', { firebase: { sign_in_provider: 'anonymous' } }).database();
const beto = env.authenticatedContext('anonBeto', { firebase: { sign_in_provider: 'anonymous' } }).database();
const nadie = env.unauthenticatedContext().database();

const EX = 'ExchangeTest000000001';
const PA = 'pidAnaAAAAAA01';
const PB = 'pidBetoBBBBB02';
const PC = 'pidCarlaCCCCC3';
const W_ANA = 'A'.repeat(43);
const W_BETO = 'B'.repeat(43);
const CLAVE = 'K'.repeat(87);
const REG = (fecha) => ({ clave: CLAVE, grupo: 'G'.repeat(44), prueba: 'P'.repeat(86), fecha });
const LISTA = (k) => 'L'.repeat(88 * (k + 1)); // (k+1) cifrados de 66 bytes en base64url
const paso = (k, pid) => ({ [`cadena/${EX}/pasos/${k}`]: { pid, lista: LISTA(k) }, [`cadena/${EX}/de/${pid}`]: String(k) });
const intercambio = (extra = {}) => ({
  owner: 'dueno', nombre: 'Navidad', fecha: '2026-12-24', estado: 'preparacion', epoca: 1, creado: 1, ...extra,
});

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

console.log('Reglas de seguridad');

await prueba('nadie puede leer la raíz ni nodos completos', async () => {
  await assertFails(owner.ref('/').get());
  await assertFails(owner.ref('intercambios').get());
  await assertFails(nadie.ref(`intercambios/${EX}`).get());
});

await prueba('un usuario anónimo no puede crear intercambios', async () => {
  await assertFails(ana.ref(`intercambios/${EX}`).set({ ...intercambio(), owner: 'anonAna' }));
});

await prueba('términos: sin aceptarlos no se puede crear un intercambio', async () => {
  await assertSucceeds(owner.ref('usuarios/dueno').set({ nombre: 'Dueño', email: 'd@x.com', creado: 1 }));
  await assertFails(owner.ref(`intercambios/${EX}`).set(intercambio()));
});

await prueba('términos: la aceptación lleva versión y la hora del servidor', async () => {
  const ahora = { '.sv': 'timestamp' };
  await assertFails(owner.ref('usuarios/dueno/aceptacion').set({ version: '2026-11-29', fecha: 1 })); // fecha inventada
  await assertFails(owner.ref('usuarios/dueno/aceptacion').set({ version: '2026-11-29' }));
  await assertFails(owner.ref('usuarios/dueno/aceptacion').set({ version: '2026-11-29', fecha: ahora, ip: 'x' }));
  await assertFails(intruso.ref('usuarios/dueno/aceptacion').set({ version: '2026-11-29', fecha: ahora }));
  await assertSucceeds(owner.ref('usuarios/dueno/aceptacion').set({ version: '2026-11-29', fecha: ahora }));
  // Editar el nombre con update conserva la aceptación.
  await assertSucceeds(owner.ref('usuarios/dueno').update({ nombre: 'Dueño Editado' }));
  if (!(await owner.ref('usuarios/dueno/aceptacion/version').get()).exists()) throw new Error('se perdió la aceptación');
});

await prueba('el dueño crea su intercambio; nadie puede crearlo a nombre de otro', async () => {
  await assertFails(intruso.ref(`intercambios/${EX}`).set(intercambio()));
  await assertSucceeds(owner.ref(`intercambios/${EX}`).set(intercambio()));
  await assertSucceeds(owner.ref(`participantes/${EX}`).set({ [PA]: { nombre: 'Ana', orden: 0 }, [PB]: { nombre: 'Beto', orden: 1 }, [PC]: { nombre: 'Carla', orden: 2 } }));
});

await prueba('presupuesto mínimo mayor que el máximo es rechazado', async () => {
  await assertFails(owner.ref(`intercambios/${EX}`).update({ presupuestoMin: 500, presupuestoMax: 100 }));
  await assertSucceeds(owner.ref(`intercambios/${EX}`).update({ presupuestoMin: 100, presupuestoMax: 500 }));
});

await prueba('otro usuario no puede editar, borrar ni listar el intercambio ajeno', async () => {
  await assertFails(intruso.ref(`intercambios/${EX}/nombre`).set('Hackeado'));
  await assertFails(intruso.ref(`intercambios/${EX}`).remove());
  await assertFails(intruso.ref(`participantes/${EX}/${PA}/nombre`).set('X'));
  await assertSucceeds(intruso.ref('intercambios').orderByChild('owner').equalTo('intruso').get());
  await assertFails(intruso.ref('intercambios').orderByChild('owner').equalTo('dueno').get());
  await assertSucceeds(owner.ref('intercambios').orderByChild('owner').equalTo('dueno').get());
});

await prueba('perfiles: solo el propio usuario lee y escribe', async () => {
  await assertSucceeds(owner.ref('usuarios/dueno').update({ nombre: 'Dueño', email: 'd@x.com' }));
  await assertFails(intruso.ref('usuarios/dueno').get());
  await assertFails(intruso.ref('usuarios/dueno/nombre').set('X'));
});

await prueba('registro del participante: credencial, sesión, bóveda y clave pública', async () => {
  await assertSucceeds(ana.ref(`bovedas/${EX}/${'v'.repeat(22)}`).set('bovedaCifrada'));
  await assertSucceeds(ana.ref(`secretos/${EX}/${PA}`).set(W_ANA));
  await assertFails(ana.ref(`sesiones/${EX}/${PA}/anonAna`).set(W_BETO)); // credencial incorrecta
  await assertSucceeds(ana.ref(`sesiones/${EX}/${PA}/anonAna`).set(W_ANA));
  await assertFails(ana.ref(`registro/${EX}/${PA}`).set({ clave: CLAVE, fecha: Date.now() - 1000 })); // sin clave de grupo
  await assertSucceeds(ana.ref(`registro/${EX}/${PA}`).set(REG(Date.now() - 1000)));
});

await prueba('nadie puede reclamar dos veces el mismo participante', async () => {
  await assertFails(beto.ref(`secretos/${EX}/${PA}`).set(W_BETO));
  await assertFails(beto.ref(`registro/${EX}/${PA}`).set(REG(1)));
  await assertFails(beto.ref(`sesiones/${EX}/${PA}/anonBeto`).set(W_BETO));
});

await prueba('un reclamo a medias (sin sesión) puede retomarse; uno completo no', async () => {
  await assertSucceeds(beto.ref(`secretos/${EX}/${PC}`).set(W_BETO)); // se interrumpe antes de la sesión
  await assertSucceeds(ana.ref(`secretos/${EX}/${PC}`).set(W_ANA)); // se puede retomar
  await assertSucceeds(ana.ref(`sesiones/${EX}/${PC}/anonAna`).set(W_ANA));
  await assertFails(beto.ref(`secretos/${EX}/${PC}`).set(W_BETO)); // ya tiene sesión: bloqueado
  await assertFails(beto.ref(`secretos/${EX}/${PA}`).set(W_BETO)); // ya registrado: bloqueado
});

await prueba('las credenciales y sesiones no son legibles por nadie (ni el organizador)', async () => {
  await assertFails(owner.ref(`secretos/${EX}`).get());
  await assertFails(owner.ref(`secretos/${EX}/${PA}`).get());
  await assertFails(ana.ref(`secretos/${EX}/${PA}`).get());
  await assertFails(owner.ref(`sesiones/${EX}`).get());
});

await prueba('las bóvedas no se pueden listar; solo leer con su identificador secreto', async () => {
  await assertFails(owner.ref(`bovedas/${EX}`).get());
  await assertSucceeds(anaOtroDispositivo.ref(`bovedas/${EX}/${'v'.repeat(22)}`).get());
  await assertFails(owner.ref(`bovedas/${EX}/${'v'.repeat(22)}`).set('otra'));
});

await prueba('el participante puede vincular un nuevo dispositivo solo con su credencial', async () => {
  await assertSucceeds(anaOtroDispositivo.ref(`sesiones/${EX}/${PA}/anonAna2`).set(W_ANA));
  await assertFails(anaOtroDispositivo.ref(`sesiones/${EX}/${PA}/anonAna`).set(W_ANA)); // uid ajeno
});

await prueba('el organizador no puede escribir el registro de un participante', async () => {
  await assertFails(owner.ref(`registro/${EX}/${PB}`).set(REG(1)));
  await assertFails(owner.ref(`registro/${EX}/${PA}/clave`).set(CLAVE.replace('K', 'Z')));
});

// Beto se registra
await assertSucceeds(beto.ref(`secretos/${EX}/${PB}`).set(W_BETO));
await assertSucceeds(beto.ref(`sesiones/${EX}/${PB}/anonBeto`).set(W_BETO));
await assertSucceeds(beto.ref(`registro/${EX}/${PB}`).set(REG(1)));

await prueba('cadena de mezcla: cada quien agrega su propio paso, una vez y sin sobrescribir', async () => {
  await assertFails(owner.ref().update(paso(0, PA))); // el organizador no baraja por nadie
  await assertFails(beto.ref().update(paso(0, PA))); // no a nombre de otra persona
  await assertFails(ana.ref().update(paso(0, PC))); // PC no tiene registro
  await assertFails(ana.ref(`cadena/${EX}/pasos/0`).set({ pid: PA, lista: LISTA(0) })); // sin índice coherente
  await assertFails(ana.ref().update({ ...paso(0, PA), [`cadena/${EX}/de/${PA}`]: '1' })); // índice distinto
  await assertSucceeds(ana.ref().update(paso(0, PA)));
  await assertFails(beto.ref().update(paso(0, PB))); // el lugar 0 ya está tomado
  await assertFails(anaOtroDispositivo.ref().update(paso(1, PA))); // Ana ya barajó
  await assertFails(beto.ref().update({ [`cadena/${EX}/pasos/1`]: { pid: PB, lista: 'x'.repeat(2641) }, [`cadena/${EX}/de/${PB}`]: '1' }));
  await assertSucceeds(beto.ref().update(paso(1, PB)));
  await assertFails(ana.ref(`cadena/${EX}/pasos/0`).remove());
  await assertSucceeds(intruso.ref(`cadena/${EX}/de`).get());
});

await prueba('cadena de mezcla: el organizador solo puede vaciarla completa en preparación', async () => {
  await assertFails(owner.ref(`cadena/${EX}/pasos/1`).remove());
  await assertFails(intruso.ref(`cadena/${EX}`).remove());
  await assertSucceeds(owner.ref(`cadena/${EX}`).remove()); // p. ej. al liberar a alguien ya barajado
  await assertSucceeds(ana.ref().update(paso(0, PA)));
  await assertSucceeds(beto.ref().update(paso(1, PB)));
});

await prueba('no se puede escribir el sorteo antes de iniciarlo', async () => {
  await assertFails(ana.ref(`sorteo/${EX}/partes/${PA}`).set('parte'));
});

await assertSucceeds(owner.ref(`intercambios/${EX}/estado`).set('sorteo'));

await prueba('tras iniciar el sorteo los participantes quedan bloqueados', async () => {
  await assertFails(owner.ref(`participantes/${EX}/${PA}/nombre`).set('Otra'));
  await assertFails(owner.ref(`participantes/${EX}/pidNuevoCCCCC3`).set({ nombre: 'Nuevo', orden: 2 }));
  await assertFails(owner.ref(`participantes/${EX}/${PA}`).remove());
  await assertFails(owner.ref(`registro/${EX}/${PA}`).remove());
  await assertFails(beto.ref(`secretos/${EX}/pidNuevoCCCCC3`).set(W_BETO));
});

await prueba('volver a preparación sin reinicio controlado (nueva época) es rechazado', async () => {
  await assertFails(owner.ref(`intercambios/${EX}/estado`).set('preparacion'));
});

await prueba('tras iniciar, el organizador no puede vaciar la cadena (solo reiniciando)', async () => {
  await assertFails(owner.ref(`cadena/${EX}`).remove());
});

await prueba('cada participante solo escribe su propia parte de descifrado, una sola vez', async () => {
  await assertFails(owner.ref(`sorteo/${EX}/partes/${PA}`).set('falsa'));
  await assertFails(beto.ref(`sorteo/${EX}/partes/${PA}`).set('falsa'));
  await assertFails(ana.ref(`sorteo/${EX}/partes/${PC}`).set('parte')); // PC no está en la cadena
  await assertFails(ana.ref(`sorteo/${EX}/partes/${PA}`).set('p'.repeat(1501)));
  await assertSucceeds(ana.ref(`sorteo/${EX}/partes/${PA}`).set('parte'));
  await assertSucceeds(anaOtroDispositivo.ref(`sorteo/${EX}/marcas/${PA}/parte`).set(true));
  await assertFails(ana.ref(`sorteo/${EX}/marcas/${PA}/ronda`).set(true)); // marca desconocida
  await assertFails(ana.ref(`sorteo/${EX}/partes/${PA}`).set('otra'));
  await assertFails(ana.ref(`sorteo/${EX}/partes/${PA}`).remove());
});

await prueba('vectores DC: autoría verificada y sin sobrescritura', async () => {
  await assertFails(owner.ref(`sorteo/${EX}/dc/${PA}`).set('v'));
  await assertSucceeds(ana.ref(`sorteo/${EX}/dc/${PA}`).set('v'));
  await assertFails(ana.ref(`sorteo/${EX}/dc/${PA}`).set('w'));
  await assertFails(ana.ref(`sorteo/${EX}/resultados`).set('x'));
});

await prueba('el organizador no puede alterar el sorteo, solo eliminarlo completo', async () => {
  await assertFails(owner.ref(`sorteo/${EX}/partes/${PB}`).set('falsa'));
  await assertFails(owner.ref(`sorteo/${EX}/alertas/${PA}`).set('falsa'));
});

await prueba('lista de deseos: solo el participante la edita, incluso durante el sorteo', async () => {
  const lista = { e0: { url: 'https://www.amazon.com.mx/dp/B000', nota: 'Talla M' }, e1: { url: 'http://tienda.mx/x' } };
  await assertSucceeds(ana.ref(`deseos/${EX}/${PA}`).set(lista));
  await assertSucceeds(anaOtroDispositivo.ref(`deseos/${EX}/${PA}/e2`).set({ url: 'https://otra.mx/y' }));
  await assertFails(beto.ref(`deseos/${EX}/${PA}`).set(lista)); // lista ajena
  await assertFails(owner.ref(`deseos/${EX}/${PA}`).set(lista)); // el organizador no escribe por otros
  await assertFails(intruso.ref(`deseos/${EX}/${PB}`).set(lista)); // sin sesión vinculada
  await assertFails(beto.ref(`deseos/${EX}/pidNadieXXXXX9`).set(lista)); // participante inexistente
});

await prueba('lista de deseos: solo enlaces http(s) válidos y con formato fijo', async () => {
  const d = (v) => beto.ref(`deseos/${EX}/${PB}`).set(v);
  await assertFails(d({ e0: { url: 'javascript:alert(1)' } }));
  await assertFails(d({ e0: { url: 'https://a.mx/con espacio' } }));
  await assertFails(d({ e0: { url: `https://a.mx/${'x'.repeat(500)}` } }));
  await assertFails(d({ e0: { url: 'https://a.mx', nota: 'n'.repeat(81) } }));
  await assertFails(d({ e0: { url: 'https://a.mx', precio: 10 } }));
  await assertFails(d({ e8: { url: 'https://a.mx' } }));
  await assertFails(d({ e0: { nota: 'sin enlace' } }));
  await assertSucceeds(d({ e7: { url: 'https://a.mx' } }));
  await assertSucceeds(beto.ref(`deseos/${EX}/${PB}`).remove());
});

await prueba('lista de deseos: legible para el intercambio; el organizador solo puede borrarla', async () => {
  await assertSucceeds(beto.ref(`deseos/${EX}`).get());
  await assertSucceeds(owner.ref(`deseos/${EX}`).get());
  await assertFails(nadie.ref(`deseos/${EX}`).get());
  await assertFails(owner.ref(`deseos/${EX}/${PA}/e0/nota`).set('Cambiada'));
  await assertFails(intruso.ref(`deseos/${EX}/${PA}`).remove());
  await assertFails(owner.ref(`deseos/${EX}/${PA}/e2`).remove()); // no puede editar la lista quitando partes
  await assertSucceeds(owner.ref(`deseos/${EX}/${PA}`).remove()); // sí borrarla completa (al liberar o eliminar)
});

await prueba('ideas del organizador: solo el dueño, solo enlaces http(s)', async () => {
  await assertSucceeds(owner.ref(`intercambios/${EX}/ideas`).set({ e0: { url: 'https://liverpool.com.mx/p', nota: 'Termo' } }));
  await assertFails(owner.ref(`intercambios/${EX}/ideas`).set({ e0: { url: 'data:text/html,hola' } }));
  await assertFails(owner.ref(`intercambios/${EX}/ideas`).set({ x: { url: 'https://a.mx' } }));
  await assertFails(intruso.ref(`intercambios/${EX}/ideas`).set({ e0: { url: 'https://a.mx' } }));
  await assertFails(ana.ref(`intercambios/${EX}/ideas/e1`).set({ url: 'https://a.mx' }));
});

await prueba('reinicio controlado: nueva época e invalidación de credenciales', async () => {
  await assertSucceeds(
    owner.ref().update({
      [`intercambios/${EX}/estado`]: 'preparacion',
      [`intercambios/${EX}/epoca`]: 2,
      [`registro/${EX}`]: null,
      [`secretos/${EX}`]: null,
      [`sesiones/${EX}`]: null,
      [`bovedas/${EX}`]: null,
      [`cadena/${EX}`]: null,
      [`sorteo/${EX}`]: null,
    }),
  );
  // La antigua credencial de Ana ya no sirve para vincular sesiones.
  await assertFails(ana.ref(`sesiones/${EX}/${PA}/anonAna`).set(W_ANA));
});

await prueba('otro usuario no puede borrar datos del intercambio; el dueño sí lo elimina todo', async () => {
  await assertFails(intruso.ref().update({ [`participantes/${EX}`]: null }));
  await assertSucceeds(
    owner.ref().update({
      [`intercambios/${EX}`]: null,
      [`participantes/${EX}`]: null,
      [`registro/${EX}`]: null,
      [`secretos/${EX}`]: null,
      [`sesiones/${EX}`]: null,
      [`bovedas/${EX}`]: null,
      [`cadena/${EX}`]: null,
      [`sorteo/${EX}`]: null,
      [`deseos/${EX}`]: null,
    }),
  );
});

await env.cleanup();
console.log(fallos ? `\n${fallos} prueba(s) fallaron` : '\nTodas las pruebas de reglas pasaron');
process.exit(fallos ? 1 : 0);
