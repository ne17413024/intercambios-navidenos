// Pruebas del algoritmo de sorteo y del protocolo criptográfico completo.
// Ejecutar: npm run test:crypto
import assert from 'node:assert/strict';
import { generarDesarreglo, esDesarregloValido } from '../src/utils/derangement.js';
import {
  crearCredenciales,
  abrirBoveda,
  construirEntrada,
  listaInicial,
  mezclar,
  construirVectorDC,
  revelar,
  ErrorProtocolo,
} from '../src/services/protocolo.js';
import { deBase64Url, aBase64Url } from '../src/services/cripto.js';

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
// Simulación de una ceremonia completa. `bd` imita lo que vería cualquiera que
// lea Firebase (organizador incluido).

async function ceremonia(nombres, { manipular } = {}) {
  const ID = 'intercambioPrueba';
  const epoca = 1;
  const pids = nombres.map((_, i) => `p${i}x${Math.random().toString(36).slice(2, 8)}`);
  const n = pids.length;
  const bd = { registro: {}, bovedas: {}, entradas: {}, rondas: [], dc: {} };
  const tokens = {};

  for (const pid of pids) {
    const c = await crearCredenciales(ID, epoca, pid);
    tokens[pid] = c.token;
    bd.registro[pid] = c.claveMezclaPublica;
    bd.bovedas[c.idBoveda] = c.bovedaCifrada;
  }
  const abrir = async (pid) => {
    const { idBoveda } = await (await import('../src/services/cripto.js')).derivarDeToken(tokens[pid], ID);
    return abrirBoveda(tokens[pid], ID, bd.bovedas[idBoveda]);
  };
  const claves = pids.map((p) => bd.registro[p]);
  for (const pid of pids) bd.entradas[pid] = await construirEntrada(await abrir(pid), ID, claves);

  let lista = listaInicial(bd.entradas, n);
  let sigma;
  for (let m = 0; m < n; m++) {
    if (manipular?.ronda === m) lista = manipular.fn(lista);
    const r = await mezclar(await abrir(pids[m]), ID, m, n, lista);
    bd.rondas.push(r);
    lista = r.lista;
    sigma = r.sigma;
  }
  const final = { lista, sigma };
  if (manipular?.final) manipular.final(final);
  const mezclaPublicas = pids.map((pid) => ({ pid, clave: bd.registro[pid] }));
  for (const pid of pids) bd.dc[pid] = await construirVectorDC(await abrir(pid), ID, final, n, mezclaPublicas);

  const resultado = {};
  const vectores = pids.map((p) => bd.dc[p]);
  for (const pid of pids) resultado[pid] = await revelar(await abrir(pid), ID, final, n, vectores);
  return { pids, resultado, bd, final, abrir, ID, n, vectores };
}

console.log('Protocolo distribuido');

await prueba('ceremonia completa (n = 2, 3, 5, 12): cada uno descubre un único destinatario válido', async () => {
  for (const n of [2, 3, 5, 12]) {
    const { pids, resultado } = await ceremonia(Array.from({ length: n }, (_, i) => `Persona ${i}`));
    const destinos = new Set();
    for (const pid of pids) {
      assert.ok(pids.includes(resultado[pid]), 'destino inexistente');
      assert.notEqual(resultado[pid], pid, 'autoasignación');
      destinos.add(resultado[pid]);
    }
    assert.equal(destinos.size, n, 'algún participante no recibe regalo o recibe dos');
  }
});

await prueba('los datos públicos no contienen identificadores ni asignaciones en claro', async () => {
  const { pids, bd, resultado } = await ceremonia(['Ana', 'Luis', 'Marta', 'Pedro']);
  const volcado = JSON.stringify({ ...bd, registro: Object.values(bd.registro), entradas: Object.values(bd.entradas), dc: Object.values(bd.dc) });
  for (const pid of pids) assert.ok(!volcado.includes(pid), 'un pid aparece en datos cifrados');
  // Sin tokens, la bóveda no se abre.
  void resultado;
});

await prueba('con un vector DC faltante no se puede revelar nada', async () => {
  const { pids, abrir, ID, final, n, vectores } = await ceremonia(['A', 'B', 'C', 'D']);
  const incompletos = vectores.slice(0, n - 1);
  await assert.rejects(revelar(await abrir(pids[0]), ID, final, n, incompletos), ErrorProtocolo);
});

await prueba('con un vector DC alterado el resultado no se descifra (no se acepta un nombre falso)', async () => {
  const { pids, abrir, ID, final, n, vectores } = await ceremonia(['A', 'B', 'C', 'D']);
  const alterado = [...vectores];
  const b = deBase64Url(alterado[1]);
  for (let i = 0; i < b.length; i++) b[i] ^= 0x5a; // altera todas las ranuras
  alterado[1] = aBase64Url(b);
  for (const pid of pids) await assert.rejects(revelar(await abrir(pid), ID, final, n, alterado), ErrorProtocolo);
});

await prueba('un mezclador que altera una entrada es detectado', async () => {
  await assert.rejects(
    ceremonia(['A', 'B', 'C', 'D'], {
      manipular: {
        ronda: 2,
        fn: (l) => {
          const b = deBase64Url(l[0]);
          b[b.length - 1] ^= 1;
          return [aBase64Url(b), ...l.slice(1)];
        },
      },
    }),
    ErrorProtocolo,
  );
});

await prueba('duplicar una entrada para rastrearla es detectado', async () => {
  await assert.rejects(
    ceremonia(['A', 'B', 'C', 'D'], { manipular: { ronda: 1, fn: (l) => [l[0], l[0], ...l.slice(2)] } }),
    ErrorProtocolo,
  );
});

await prueba('sustituir un seudónimo en la lista final es detectado por su dueño', async () => {
  const { generarParECDH } = await import('../src/services/cripto.js');
  const falso = aBase64Url((await generarParECDH()).publicaRaw);
  await assert.rejects(
    ceremonia(['A', 'B', 'C', 'D'], { manipular: { final: (f) => { f.lista[0] = falso; } } }),
    (e) => e instanceof ErrorProtocolo && e.codigo === 'ausente',
  );
});

await prueba('un sigma con autoasignación es rechazado', async () => {
  await assert.rejects(
    ceremonia(['A', 'B', 'C'], { manipular: { final: (f) => { f.sigma = [0, 2, 1]; } } }),
    ErrorProtocolo,
  );
});

await prueba('un token incorrecto no abre la bóveda', async () => {
  const c = await crearCredenciales('X', 1, 'pid1');
  const otro = await crearCredenciales('X', 1, 'pid2');
  await assert.rejects(abrirBoveda(otro.token, 'X', c.bovedaCifrada), ErrorProtocolo);
});

console.log(fallos ? `\n${fallos} prueba(s) fallaron` : '\nTodas las pruebas pasaron');
process.exit(fallos ? 1 : 0);
