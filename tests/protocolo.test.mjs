// Pruebas del algoritmo de sorteo y del protocolo criptográfico.
// Ejecutar: npm run test:crypto
import assert from 'node:assert/strict';
import { generarDesarreglo, esDesarregloValido } from '../src/utils/derangement.js';
import {
  crearCredenciales,
  abrirBoveda,
  contexto,
  sortear,
  abrirResultado,
  registroVigente,
  ErrorProtocolo,
} from '../src/services/protocolo.js';
import { deBase64Url, aBase64Url } from '../src/services/cripto.js';
import { deducirFaltantes, asignacionSegura } from '../src/utils/recuperacion.js';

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


// ---------------------------------------------------------------------------
// Sorteo completo. `bd` imita lo que vería cualquiera que lea Firebase.
console.log('Sorteo con resultados cifrados');

const ID = 'intercambioPrueba';
const EPOCA = 1;
const CTX = contexto(ID, EPOCA);

/** Inscribe a todos y devuelve { orden, registro, bovedas: { pid: boveda } }. */
async function inscribir(n, epoca = EPOCA) {
  const orden = Array.from({ length: n }, (_, i) => ({ pid: `p${i}x${Math.random().toString(36).slice(2, 8)}`, nombre: `P${i}` }));
  const registro = {};
  const bovedas = {};
  for (const { pid } of orden) {
    const c = await crearCredenciales(ID, epoca, pid);
    registro[pid] = { ...c.publico, fecha: 1 };
    bovedas[pid] = await abrirBoveda(c.token, ID, c.bovedaCifrada);
  }
  return { orden, registro, bovedas };
}

async function revelarTodos({ orden, bovedas }, resultados, ctx = CTX) {
  const out = {};
  for (const { pid } of orden) out[pid] = await abrirResultado(bovedas[pid], ctx, resultados[pid]);
  return out;
}

await prueba('cada quien descifra su resultado: sin autoasignaciones y un regalo por persona (n = 2, 3, 5, 12, 30)', async () => {
  for (const n of [2, 3, 5, 12, 30]) {
    const ins = await inscribir(n);
    const resultados = await sortear(CTX, ins.orden, ins.registro);
    assert.equal(Object.keys(resultados).length, n);
    const asignacion = await revelarTodos(ins, resultados);
    const destinos = new Set(Object.values(asignacion));
    assert.equal(destinos.size, n, `n=${n}: alguien recibe dos regalos`);
    for (const { pid } of ins.orden) {
      assert.notEqual(asignacion[pid], pid);
      assert.ok(ins.registro[asignacion[pid]], 'destino desconocido');
    }
  }
});

await prueba('la asignación es uniforme sobre los 9 desarreglos de n=4', async () => {
  const ins = await inscribir(4);
  const indice = Object.fromEntries(ins.orden.map((p, i) => [p.pid, i]));
  const conteo = new Map();
  const muestras = 1800;
  for (let k = 0; k < muestras; k++) {
    const asignacion = await revelarTodos(ins, await sortear(CTX, ins.orden, ins.registro));
    const c = ins.orden.map((p) => indice[asignacion[p.pid]]).join(',');
    conteo.set(c, (conteo.get(c) || 0) + 1);
  }
  assert.equal(conteo.size, 9);
  const esperado = muestras / 9;
  let chi2 = 0;
  for (const v of conteo.values()) chi2 += (v - esperado) ** 2 / esperado;
  assert.ok(chi2 < 26.1, `chi²=${chi2.toFixed(1)}`);
});

await prueba('los datos públicos no contienen identificadores ni nombres en claro', async () => {
  const ins = await inscribir(5);
  const resultados = await sortear(CTX, ins.orden, ins.registro);
  const publico = JSON.stringify(Object.values(resultados)) + JSON.stringify(Object.values(ins.registro).map((r) => r.clave));
  for (const { pid } of ins.orden) assert.ok(!publico.includes(pid));
  for (const c of Object.values(resultados)) assert.equal(c.length, 167); // longitud fija: no revela el destino
});

await prueba('nadie puede abrir el resultado de otra persona', async () => {
  const ins = await inscribir(3);
  const resultados = await sortear(CTX, ins.orden, ins.registro);
  const [a, b] = ins.orden;
  await assert.rejects(abrirResultado(ins.bovedas[a.pid], CTX, resultados[b.pid]), ErrorProtocolo);
});

await prueba('un resultado alterado, de otro intercambio o de otra época no se acepta', async () => {
  const ins = await inscribir(3);
  const resultados = await sortear(CTX, ins.orden, ins.registro);
  const { pid } = ins.orden[0];
  const bytes = deBase64Url(resultados[pid]);
  bytes[bytes.length - 20] ^= 1;
  await assert.rejects(abrirResultado(ins.bovedas[pid], CTX, aBase64Url(bytes)), ErrorProtocolo);
  await assert.rejects(abrirResultado(ins.bovedas[pid], contexto('otro', EPOCA), resultados[pid]), ErrorProtocolo);
  await assert.rejects(abrirResultado(ins.bovedas[pid], contexto(ID, 2), resultados[pid]), ErrorProtocolo);
  await assert.rejects(abrirResultado(ins.bovedas[pid], CTX, 'basura'), ErrorProtocolo);
});

await prueba('no se sortea si falta alguien, con 1 persona o con un registro de la versión anterior', async () => {
  const ins = await inscribir(3);
  const incompleto = { ...ins.registro };
  delete incompleto[ins.orden[1].pid];
  await assert.rejects(sortear(CTX, ins.orden, incompleto), /P1/);
  await assert.rejects(sortear(CTX, ins.orden.slice(0, 1), ins.registro), ErrorProtocolo);
  const anterior = { ...ins.registro, [ins.orden[2].pid]: { ...ins.registro[ins.orden[2].pid], grupo: 'G'.repeat(44) } };
  assert.equal(registroVigente(anterior[ins.orden[2].pid]), false);
  await assert.rejects(sortear(CTX, ins.orden, anterior), ErrorProtocolo);
});

await prueba('un token incorrecto no abre la bóveda', async () => {
  const c = await crearCredenciales('X', 1, 'pid1');
  const otro = await crearCredenciales('X', 1, 'pid2');
  await assert.rejects(abrirBoveda(otro.token, 'X', c.bovedaCifrada), ErrorProtocolo);
});

// ---------------------------------------------------------------------------
console.log('Recuperación por descarte');

await prueba('con una persona faltante se deduce su resultado exacto', () => {
  const pids = ['A', 'B', 'C', 'D', 'E'];
  const asig = { A: 'C', B: 'A', C: 'E', D: 'B', E: 'D' };
  for (const perdido of pids) {
    const ayuda = Object.fromEntries(Object.entries(asig).filter(([g]) => g !== perdido));
    const r = deducirFaltantes(pids, ayuda);
    assert.deepEqual(r.faltan, [perdido]);
    assert.equal(r.opciones.length, 1);
    assert.equal(r.opciones[0][perdido], asig[perdido]);
    assert.equal(asignacionSegura(r.faltan, r.opciones)[perdido], asig[perdido]);
  }
});

await prueba('con varias faltantes, todo reparto sugerido completa un desarreglo válido', () => {
  for (let k = 0; k < 300; k++) {
    const n = 4 + (k % 9);
    const pids = Array.from({ length: n }, (_, i) => `p${i}`);
    const perm = generarDesarreglo(n);
    const asig = Object.fromEntries(pids.map((p, i) => [p, pids[perm[i]]]));
    const perdidos = new Set([k % n, (k + 1) % n, (k + 3) % n].slice(0, 1 + (k % 3)).map((i) => pids[i]));
    const ayuda = Object.fromEntries(Object.entries(asig).filter(([g]) => !perdidos.has(g)));
    const r = deducirFaltantes(pids, ayuda);
    assert.ok(r.opciones.length >= 1);
    assert.ok(r.opciones.some((o) => [...perdidos].every((g) => o[g] === asig[g]))); // el real está entre las opciones
    for (const o of r.opciones) {
      const completo = { ...ayuda, ...o };
      assert.equal(new Set(Object.values(completo)).size, n);
      for (const p of pids) assert.notEqual(completo[p], p);
    }
    const seguras = asignacionSegura(r.faltan, r.opciones);
    for (const g of r.faltan) if (seguras[g]) assert.equal(seguras[g], asig[g]);
  }
});

await prueba('detecta resultados repetidos y datos ajenos', () => {
  const pids = ['A', 'B', 'C', 'D'];
  const r = deducirFaltantes(pids, { A: 'B', C: 'B' });
  assert.deepEqual(r.repetidos, ['B']);
  assert.equal(r.opciones.length, 0);
  const s = deducirFaltantes(pids, { A: 'Z', B: 'C' }); // Z no es participante: se ignora
  assert.deepEqual(s.faltan, ['A', 'C', 'D']);
  assert.deepEqual(deducirFaltantes(pids, null).faltan, pids);
});

console.log(fallos ? `\n${fallos} prueba(s) fallaron` : '\nTodas las pruebas pasaron');
process.exit(fallos ? 1 : 0);
