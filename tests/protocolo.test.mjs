// Pruebas del algoritmo de sorteo y del protocolo criptográfico completo.
// Ejecutar: npm run test:crypto
import assert from 'node:assert/strict';
import { generarDesarreglo, esDesarregloValido } from '../src/utils/derangement.js';
import {
  crearCredenciales,
  abrirBoveda,
  contexto,
  validarRegistro,
  leerCadena,
  siguientePaso,
  listaFinal,
  crearParteDescifrado,
  descifrarFinal,
  construirVectorDC,
  revelar,
  ErrorProtocolo,
} from '../src/services/protocolo.js';
import { deBase64Url, aBase64Url, derivarDeToken, generarParECDH } from '../src/services/cripto.js';
import { rngDeterminista, generarClaveGrupo, probarClave, TAM_PAR } from '../src/services/grupo.js';
import { barajar } from '../src/utils/aleatorio.js';

let fallos = 0;
async function prueba(nombre, fn) {
  try {
    await fn();
    console.log(`  ✔ ${nombre}`);
  } catch (e) {
    fallos++;
    console.log(`  ✘ ${nombre}\n    ${e.stack}`);
  }
}

// ---------------------------------------------------------------------------
console.log('Algoritmo de desarreglo');

await prueba('sin autoasignaciones y permutación completa (n = 2..40, 2000 muestras c/u)', () => {
  for (let n = 2; n <= 40; n++) {
    for (let k = 0; k < 2000; k++) {
      const s = generarDesarreglo(n);
      assert.ok(esDesarregloValido(s, n), `n=${n} inválido: ${s}`);
    }
  }
});

await prueba('distribución uniforme sobre los 9 desarreglos de n=4 y los 44 de n=5', () => {
  for (const [n, D] of [[4, 9], [5, 44]]) {
    const muestras = 200000;
    const conteo = new Map();
    for (let k = 0; k < muestras; k++) {
      const c = generarDesarreglo(n).join(',');
      conteo.set(c, (conteo.get(c) || 0) + 1);
    }
    assert.equal(conteo.size, D, `n=${n}: se esperaban ${D} desarreglos distintos`);
    const esperado = muestras / D;
    let chi2 = 0;
    for (const v of conteo.values()) chi2 += (v - esperado) ** 2 / esperado;
    // Valor crítico chi² al 99.9 %: gl=8 → 26.1 ; gl=43 → 77.4
    const critico = n === 4 ? 26.1 : 77.4;
    assert.ok(chi2 < critico, `n=${n}: chi²=${chi2.toFixed(1)} supera ${critico}`);
  }
});

await prueba('rechaza tamaños inválidos', () => {
  assert.throws(() => generarDesarreglo(1));
  assert.ok(!esDesarregloValido([0, 1], 2));
  assert.ok(!esDesarregloValido([1, 0, 0], 3));
});


await prueba('con el generador determinista la asignación sigue siendo uniforme (n=4, semillas distintas)', () => {
  const muestras = 90000;
  const conteo = new Map();
  for (let k = 0; k < muestras; k++) {
    const semilla = new Uint8Array(8);
    new DataView(semilla.buffer).setUint32(0, k);
    const c = generarDesarreglo(4, rngDeterminista(semilla)).join(',');
    conteo.set(c, (conteo.get(c) || 0) + 1);
  }
  assert.equal(conteo.size, 9);
  const esperado = muestras / 9;
  let chi2 = 0;
  for (const v of conteo.values()) chi2 += (v - esperado) ** 2 / esperado;
  assert.ok(chi2 < 26.1, `chi²=${chi2.toFixed(1)}`);
  // Misma semilla → misma asignación (todos calculan lo mismo).
  const s = new Uint8Array([1, 2, 3]);
  assert.deepEqual(generarDesarreglo(9, rngDeterminista(s)), generarDesarreglo(9, rngDeterminista(s)));
});

// ---------------------------------------------------------------------------
// Simulación de una ceremonia completa. `bd` imita lo que vería cualquiera que
// lea Firebase (organizador incluido). Nadie actúa en un orden fijo: la
// inscripción, las partes y los sellos llegan en órdenes aleatorios distintos.

const ID = 'intercambioPrueba';
const EPOCA = 1;
const CTX = contexto(ID, EPOCA);

async function inscribir(nombres) {
  const pids = nombres.map((_, i) => `p${i}x${Math.random().toString(36).slice(2, 8)}`);
  const orden = pids.map((pid, i) => ({ pid, nombre: nombres[i], orden: i }));
  const bd = { registro: {}, bovedas: {}, cadena: { pasos: {}, de: {} }, partes: {}, dc: {} };
  const tokens = {};
  for (const pid of pids) {
    const c = await crearCredenciales(ID, EPOCA, pid);
    tokens[pid] = c.token;
    bd.registro[pid] = c.publico;
    bd.bovedas[c.idBoveda] = c.bovedaCifrada;
  }
  const abrir = async (pid) => {
    const { idBoveda } = await derivarDeToken(tokens[pid], ID);
    return abrirBoveda(tokens[pid], ID, bd.bovedas[idBoveda]);
  };
  return { pids, orden, bd, abrir, n: pids.length };
}

/** Cada quien agrega su paso a la cadena, en el orden dado (orden de llegada). */
async function barajarTodos(ctx, llegada = barajar(ctx.pids), { manipularPaso } = {}) {
  const { bd, abrir, orden } = ctx;
  for (const pid of llegada) {
    const claves = validarRegistro(bd.registro, orden, CTX);
    const paso = siguientePaso(await abrir(pid), leerCadena(bd.cadena, claves), claves);
    if (manipularPaso?.k === paso.k) paso.lista = manipularPaso.fn(paso.lista, paso.k);
    bd.cadena.pasos[paso.k] = { pid, lista: paso.lista };
    bd.cadena.de[pid] = String(paso.k);
  }
}

async function completar(ctx, { manipularParte, manipularFinal } = {}) {
  const { bd, abrir, orden, n } = ctx;
  const claves = validarRegistro(bd.registro, orden, CTX);
  const final = listaFinal(leerCadena(bd.cadena, claves), orden);
  assert.ok(final, 'la cadena debería estar completa');
  for (const pid of barajar(ctx.pids)) bd.partes[pid] = crearParteDescifrado(await abrir(pid), CTX, final, n);
  if (manipularParte) manipularParte(bd.partes);
  const descifrado = descifrarFinal(CTX, final, orden, bd.partes, claves);
  if (manipularFinal) manipularFinal(descifrado);
  const dc = orden.map((p) => ({ pid: p.pid, clave: claves[p.pid].dc }));
  for (const pid of barajar(ctx.pids)) bd.dc[pid] = await construirVectorDC(await abrir(pid), CTX, descifrado, n, dc);
  const vectores = orden.map((p) => bd.dc[p.pid]);
  const resultado = {};
  for (const pid of ctx.pids) resultado[pid] = await revelar(await abrir(pid), CTX, descifrado, n, vectores);
  return { resultado, descifrado, vectores, final, claves };
}

async function ceremonia(nombres, opciones = {}) {
  const ctx = await inscribir(nombres);
  await barajarTodos(ctx, undefined, opciones);
  return { ...ctx, ...(await completar(ctx, opciones)) };
}

function comprobarAsignacion(pids, resultado) {
  const destinos = new Set();
  for (const pid of pids) {
    assert.ok(pids.includes(resultado[pid]), 'destino inexistente');
    assert.notEqual(resultado[pid], pid, 'autoasignación');
    destinos.add(resultado[pid]);
  }
  assert.equal(destinos.size, pids.length, 'algún participante no recibe regalo o recibe dos');
}

console.log('Protocolo distribuido sin turnos');

await prueba('ceremonia completa (n = 2, 3, 5, 12) con llegadas en orden aleatorio', async () => {
  for (const n of [2, 3, 5, 12]) {
    const { pids, resultado } = await ceremonia(Array.from({ length: n }, (_, i) => `Persona ${i}`));
    comprobarAsignacion(pids, resultado);
  }
});

await prueba('el orden de inscripción no importa (mismo grupo, órdenes distintos)', async () => {
  const ctx = await inscribir(['A', 'B', 'C', 'D', 'E']);
  await barajarTodos(ctx, [...ctx.pids].reverse());
  comprobarAsignacion(ctx.pids, (await completar(ctx)).resultado);
});

await prueba('con 30 participantes (el máximo) también funciona', async () => {
  const { pids, resultado } = await ceremonia(Array.from({ length: 30 }, (_, i) => `P${i}`));
  comprobarAsignacion(pids, resultado);
});

await prueba('todos calculan la misma lista final y la misma asignación', async () => {
  const ctx = await inscribir(['A', 'B', 'C', 'D']);
  await barajarTodos(ctx);
  const { descifrado, final, claves } = await completar(ctx);
  const otra = descifrarFinal(CTX, final, ctx.orden, ctx.bd.partes, claves);
  assert.deepEqual(otra, descifrado);
});

await prueba('cada paso de la cadena re-aleatoriza todo: ningún cifrado se repite entre pasos', async () => {
  const ctx = await inscribir(['A', 'B', 'C', 'D']);
  await barajarTodos(ctx);
  const vistos = new Set();
  for (let k = 0; k < ctx.n; k++) {
    const b = deBase64Url(ctx.bd.cadena.pasos[k].lista);
    for (let i = 0; i < b.length; i += TAM_PAR) {
      const par = aBase64Url(b.subarray(i, i + TAM_PAR));
      assert.ok(!vistos.has(par), `el paso ${k} reutiliza un cifrado anterior`);
      vistos.add(par);
    }
  }
});

await prueba('los datos públicos no contienen identificadores ni asignaciones en claro', async () => {
  const { pids, bd, vectores } = await ceremonia(['Ana', 'Luis', 'Marta', 'Pedro']);
  const volcado = JSON.stringify({
    r: Object.values(bd.registro),
    c: Object.values(bd.cadena.pasos).map((p) => p.lista),
    p: Object.values(bd.partes),
    vectores,
  });
  for (const pid of pids) assert.ok(!volcado.includes(pid), 'un pid aparece en datos cifrados');
});

await prueba('una clave de grupo sin prueba válida (clave trampa) es rechazada', async () => {
  const ctx = await inscribir(['A', 'B', 'C']);
  const trampa = generarClaveGrupo();
  const pid = ctx.pids[1];
  ctx.bd.registro[pid] = { ...ctx.bd.registro[pid], grupo: aBase64Url(trampa.publica) };
  assert.throws(() => validarRegistro(ctx.bd.registro, ctx.orden, CTX), (e) => e.codigo === 'registro');
  // Una prueba hecha para otro intercambio tampoco sirve.
  ctx.bd.registro[pid].prueba = aBase64Url(probarClave(trampa.secreta, trampa.publica, `otro|1|clave|${pid}`));
  assert.throws(() => validarRegistro(ctx.bd.registro, ctx.orden, CTX), (e) => e.codigo === 'registro');
});

await prueba('una cadena con huecos, pasos repetidos o tamaños incorrectos es rechazada', async () => {
  const ctx = await inscribir(['A', 'B', 'C']);
  await barajarTodos(ctx);
  const claves = validarRegistro(ctx.bd.registro, ctx.orden, CTX);
  const copia = () => JSON.parse(JSON.stringify(ctx.bd.cadena));
  const hueco = copia();
  delete hueco.pasos[1];
  assert.throws(() => leerCadena(hueco, claves), (e) => e.codigo === 'cadena');
  const repetido = copia();
  repetido.pasos[2].pid = repetido.pasos[0].pid;
  assert.throws(() => leerCadena(repetido, claves), (e) => e.codigo === 'cadena');
  const corto = copia();
  corto.pasos[2].lista = corto.pasos[1].lista;
  assert.throws(() => leerCadena(corto, claves), (e) => e.codigo === 'cadena');
});

await prueba('un mezclador que sustituye el cifrado de otra persona es detectado', async () => {
  // Reemplaza el primer cifrado por una copia del segundo (rastreo/sustitución).
  const fn = (lista) => {
    const b = deBase64Url(lista);
    b.set(b.slice(TAM_PAR, 2 * TAM_PAR), 0);
    return aBase64Url(b);
  };
  await assert.rejects(
    ceremonia(['A', 'B', 'C', 'D'], { manipularPaso: { k: 2, fn } }),
    (e) => e instanceof ErrorProtocolo && ['ausente', 'final'].includes(e.codigo),
  );
});

await prueba('un mezclador que altera bytes de un cifrado es detectado', async () => {
  const fn = (lista) => {
    const b = deBase64Url(lista);
    b[TAM_PAR - 1] ^= 1;
    return aBase64Url(b);
  };
  await assert.rejects(ceremonia(['A', 'B', 'C', 'D'], { manipularPaso: { k: 1, fn } }));
});

await prueba('una parte de descifrado falsa o copiada de otra persona es rechazada', async () => {
  const falsas = [
    (partes) => {
      const [a] = Object.keys(partes);
      const b = deBase64Url(partes[a]);
      b.set(b.slice(33, 66), 0); // cambia un D_k por otro punto válido
      partes[a] = aBase64Url(b);
    },
    (partes) => {
      const [a, b] = Object.keys(partes);
      partes[a] = partes[b];
    },
  ];
  for (const manipularParte of falsas) {
    await assert.rejects(ceremonia(['A', 'B', 'C'], { manipularParte }), (e) => e.codigo === 'parte');
  }
});

await prueba('sin la parte de alguien no se puede descifrar la lista final', async () => {
  const ctx = await inscribir(['A', 'B', 'C']);
  await barajarTodos(ctx);
  await assert.rejects(
    completar(ctx, { manipularParte: (partes) => delete partes[ctx.pids[0]] }),
    (e) => e.codigo === 'pendiente',
  );
});

await prueba('sustituir un seudónimo en la lista final es detectado por su dueño', async () => {
  const falso = aBase64Url((await generarParECDH()).publicaRaw);
  await assert.rejects(
    ceremonia(['A', 'B', 'C', 'D'], { manipularFinal: (f) => { f.lista[0] = falso; } }),
    (e) => e instanceof ErrorProtocolo && e.codigo === 'ausente',
  );
});

await prueba('un sigma con autoasignación es rechazado', async () => {
  await assert.rejects(
    ceremonia(['A', 'B', 'C'], { manipularFinal: (f) => { f.sigma = [0, 2, 1]; } }),
    ErrorProtocolo,
  );
});

await prueba('con un vector DC faltante no se puede revelar nada', async () => {
  const { pids, abrir, descifrado, n, vectores } = await ceremonia(['A', 'B', 'C', 'D']);
  await assert.rejects(revelar(await abrir(pids[0]), CTX, descifrado, n, vectores.slice(0, n - 1)), ErrorProtocolo);
});

await prueba('con un vector DC alterado el resultado no se descifra (no se acepta un nombre falso)', async () => {
  const { pids, abrir, descifrado, n, vectores } = await ceremonia(['A', 'B', 'C', 'D']);
  const alterado = [...vectores];
  const b = deBase64Url(alterado[1]);
  for (let i = 0; i < b.length; i++) b[i] ^= 0x5a;
  alterado[1] = aBase64Url(b);
  for (const pid of pids) await assert.rejects(revelar(await abrir(pid), CTX, descifrado, n, alterado), ErrorProtocolo);
});

await prueba('un token incorrecto no abre la bóveda', async () => {
  const c = await crearCredenciales('X', 1, 'pid1');
  const otro = await crearCredenciales('X', 1, 'pid2');
  await assert.rejects(abrirBoveda(otro.token, 'X', c.bovedaCifrada), ErrorProtocolo);
});

console.log(fallos ? `\n${fallos} prueba(s) fallaron` : '\nTodas las pruebas pasaron');
process.exit(fallos ? 1 : 0);
