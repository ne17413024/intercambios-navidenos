# 🔐 Diseño de privacidad del sorteo

Este documento explica **cómo** se consigue que el organizador no conozca las
asignaciones sin backend propio ni Cloud Functions, **qué** se garantiza
exactamente y **cuáles son los límites** honestos del diseño.

---

## 1. El problema

Sin un servidor de confianza, todo el código se ejecuta en navegadores. El
navegador del organizador puede inspeccionarse o modificarse, así que:

- Si el navegador del organizador **realiza el sorteo**, el organizador puede
  conocerlo (aunque la interfaz lo oculte).
- Si el navegador del organizador **genera los tokens** de los participantes, el
  organizador puede descifrar cualquier resultado.

Ocultar datos en la interfaz o "cifrar con una clave que el organizador también
tuvo" **no** cumple el requisito. Por eso ninguna de las dos cosas ocurre en este
diseño.

## 2. La solución: un sorteo distribuido entre los participantes, sin turnos

El sorteo lo realizan **juntos los navegadores de los participantes**, y
ninguno tiene que esperar a otro ni estar conectado al mismo tiempo. Se usan
tres técnicas clásicas de criptografía:

1. una **red de mezcla de re-cifrado** (ElGamal sobre P-256): cada quien
   re-aleatoriza y baraja la lista cifrada al inscribirse, en el orden en que
   llegue;
2. un **descifrado conjunto** con clave compartida: la lista solo se puede
   abrir con la parte de **todos**, y cada parte va con una prueba de que es
   correcta;
3. una **DC-net** (red de "cenas de criptógrafos") con ranuras reservadas para
   entregar cada resultado sin revelar quién lo escribió.

### Flujo

| Fase | Quién | Qué ocurre |
|---|---|---|
| 0. Preparación | Organizador | Crea el intercambio con los **nombres**. Comparte invitaciones **sin secretos** (`/intercambio/ID/unirse/PID`). |
| 1. Inscripción | Cada participante, en su dispositivo | Genera con `crypto.getRandomValues()` un **token de 256 bits** y tres pares de claves P-256: **grupo** (ElGamal; publica *X = x·G* con una **prueba de conocimiento** de Schnorr), **DC** (rellenos de la DC-net) y **seudónimo** (secreta). Las privadas van en una **bóveda cifrada** (AES-256-GCM) con una clave derivada del token (HKDF). Su enlace privado es `/intercambio/ID/resultado#TOKEN`; el token va en el **fragmento**, que el navegador nunca envía al servidor. |
| 2. Cadena de mezcla | Cada participante, **al inscribirse** (en cualquier orden) | Toma la lista cifrada del paso anterior, la **convierte** a la nueva clave conjunta *Y + X* (sumando *x·a* a cada cifrado), agrega **su seudónimo** cifrado, **re-aleatoriza** todos los cifrados y los **baraja**. Si dos personas se inscriben a la vez, las reglas aceptan solo a una y la otra reintenta sobre la lista nueva. |
| 3. Inicio | Organizador | Cierra la inscripción cuando todos están en la cadena. Las reglas bloquean la lista de participantes. |
| 4. Partes de descifrado | Cada participante (1.ª visita, cualquier orden) | Publica *D = x·a* para cada cifrado de la lista final, con una prueba de **igualdad de logaritmos** (Chaum–Pedersen, por lotes) de que usó la misma *x* de su clave. Con las partes de todos aparece la lista final de seudónimos. La asignación σ se deriva de un **hash de la propia lista** (nadie la elige): el seudónimo en la posición *k* le regala al de σ(*k*). |
| 5. Sellado | Cada participante (2.ª visita, cualquier orden) | Verifica **todas** las pruebas y que **su** seudónimo esté en la lista final. Cifra su identificador con una clave ECDH entre **su** seudónimo y el de **quien le regala**, y lo coloca en la ranura de ese seudónimo dentro de un vector enmascarado con rellenos compartidos por pares (DC-net). |
| 6. Revelación | Cada participante | Combina (XOR) los vectores de todos: los rellenos se cancelan y aparecen los sellos. Solo puede abrir **su** ranura, y lo hace **localmente**. |

Después de iniciar, cada participante abre su enlace **dos veces** (o una, si
deja la página abierta) en el momento que quiera; la página hace su parte en
segundos y le dice qué falta y a quién. Quien completa el último paso ve su
resultado en esa misma visita; los demás lo ven la próxima vez que entren.

### Algoritmo de asignación

`src/utils/derangement.js` implementa el algoritmo de **Martínez, Panholzer y
Prodinger (2008)** para generar un desarreglo **uniformemente aleatorio** (sin
puntos fijos) en tiempo lineal esperado, sin el método ingenuo de "barajar y
repetir". La semilla es un hash SHA-256 de la lista
final cifrada (en modo contador), así que todos calculan la **misma** σ sin que
nadie la elija. Como las posiciones finales ya están barajadas por todos, la
asignación resultante es uniforme sobre todos los desarreglos posibles mientras
al menos otro participante sea honesto. Quien baraja al final podría probar
varias mezclas para cambiar σ, pero no sabe qué posición es de quién (salvo la
suya), así que no puede elegir a quién le regala.

Garantías verificadas en `tests/protocolo.test.mjs`:
- nadie se asigna a sí mismo (n = 2…40, 2 000 muestras por tamaño);
- cada persona da y recibe exactamente un regalo;
- distribución uniforme (prueba χ² sobre los 9 desarreglos de n = 4 y los 44 de n = 5).

## 3. Qué ve cada quien

| Dato | Organizador | Cualquier persona con el ID | Dueño del proyecto Firebase |
|---|---|---|---|
| Nombres de participantes | ✅ | ✅ | ✅ |
| Quién se registró (sí/no) | ✅ | ✅ | ✅ |
| Tokens privados | ❌ nunca existen fuera del dispositivo del participante | ❌ | ❌ |
| Credencial de escritura (derivada del token) | ❌ (`.read` denegado) | ❌ | ✅ (consola) |
| Bóvedas cifradas | ❌ no se pueden listar | solo con el ID secreto, y siguen cifradas | ✅ cifradas |
| Claves públicas, cadena de mezcla, partes de descifrado, vectores DC | ✅ cifrados | ✅ cifrados | ✅ cifrados |
| Lista final de seudónimos (cuando todos aportaron su parte) | ✅ sin relación con nombres | ✅ | ✅ |
| **Asignaciones** | ❌ | ❌ | ❌ |

## 4. Qué se garantiza

**Contra un organizador pasivo** (que lee todo lo que las reglas le permiten,
o incluso todo Firebase): no puede conocer ninguna asignación. Para relacionar un
seudónimo con una persona tendría que conocer las permutaciones y los valores
aleatorios secretos de **todos** los que barajaron después de esa persona,
incluida ella misma. Tampoco puede descifrar la cadena antes de tiempo: la clave
conjunta necesita la parte de **cada** participante, y las pruebas de
conocimiento impiden registrar una clave "trampa" que anule las de los demás.

**Contra un organizador que además participa en el intercambio:** solo conoce su
propia asignación, como cualquier otro participante. Las parejas de los demás
quedan ocultas mientras al menos otro participante sea honesto.

**Contra manipulaciones activas** (alterar, duplicar o sustituir cifrados de la
cadena, publicar partes de descifrado falsas, alterar vectores): antes de sellar,
cada participante honesto verifica las pruebas de todos, que la lista final no
tenga repetidos y que **su** seudónimo esté en ella. Como el resultado solo se
puede abrir cuando están los sellos de **todos**, y quien detecta un problema
publica una alerta en vez de sellar, cualquier inconsistencia **detiene el sorteo
antes de revelar nada**; el organizador debe reiniciarlo. Una parte de
descifrado falsa identifica a su autor (su prueba no verifica). Quien altere la
cadena de mezcla es detectado, pero no identificado: los pasos de mezcla no
llevan pruebas de barajado (son complejas y lentas para un teléfono). Los sellos están
autenticados (AES-GCM con una clave que solo conocen giver y receptor), así que
no se puede hacer creer a alguien un nombre falso.

**Reglas de Firebase** (probadas en `tests/reglas.test.mjs` contra el emulador):
cada paso solo puede escribirlo su autor y una sola vez. El organizador no puede
escribir en nombre de un participante, alterar el sorteo ni modificar la lista
después de iniciarlo. Tampoco puede volver a preparación sin un reinicio
controlado, que incrementa la época y borra todas las credenciales.

## 5. Límites (léelos)

1. **Integridad del código desplegado.** Los participantes ejecutan el código que
   sirve Firebase Hosting. Quien controla el despliegue podría publicar una versión
   modificada que filtre secretos. Es inevitable en cualquier app web sin servidor
   de confianza. Si el organizador es también quien despliega la app, los
   participantes confían en que no la modifique (el código es abierto y se puede
   auditar).
2. **Suplantación al registrarse.** Las invitaciones no son secretas: alguien
   podría abrir la invitación de otra persona antes que ella. **Es detectable**: la
   persona real verá "ya registrado" y avisará; el organizador usa *Liberar* (o
   *Reiniciar*). Por eso la página pide confirmar "Sí, soy …".
3. **Participantes ficticios.** Si el organizador inventa nombres y controla esos
   registros, obtiene la información que tendrían esos participantes. Los
   participantes ven la lista completa de nombres y pueden detectarlo.
4. **Con 2 participantes** el resultado es obvio para todos. La app lo advierte.
5. **Colusión.** Si todos los participantes excepto uno se coluden, pueden deducir
   las asignaciones. Es inherente a cualquier intercambio.
6. **Disponibilidad.** Después de iniciar, todos tienen que abrir su enlace dos
   veces (en cualquier orden y momento, sin coincidir); el resultado aparece
   cuando el último completa su parte. Si alguien pierde su enlace después de
   iniciar, hay que reiniciar. Si el organizador **libera** a alguien que ya
   barajó, la cadena se vacía (su cifrado ya está mezclado con los demás y no se
   puede quitar solo) y los demás tienen que abrir su enlace una vez más antes de
   iniciar.
   Por eso se ofrece "Recordar en este dispositivo" (guarda el token **solo** en el
   `localStorage` del propio participante; se puede desactivar).
7. **El dueño del proyecto Firebase** puede leer las credenciales de escritura, que
   no permiten descifrar nada pero sí escribir en nombre de un participante. Cualquier
   manipulación activa así sería detectada por las verificaciones del punto 4.

## 6. Primitivas utilizadas

Web Crypto API:

- `crypto.getRandomValues()`: tokens, IDs, barajado y escalares aleatorios (sin sesgo de módulo).
- ECDH P-256 + HKDF-SHA-256 + AES-256-GCM: sellos y bóveda.
- AES-256-CTR: generación de rellenos de la DC-net.

[`@noble/curves`](https://github.com/paulmillr/noble-curves) y `@noble/hashes`
(auditadas), porque Web Crypto no permite operar con puntos de la curva:

- ElGamal sobre P-256 con re-cifrado: cadena de mezcla y descifrado conjunto.
- Prueba de conocimiento de Schnorr: cada clave de grupo (evita claves trampa).
- Prueba de igualdad de logaritmos de Chaum–Pedersen, agregada por lotes con
  pesos que dependen de las propias partes: cada parte de descifrado.
- Fiat–Shamir con SHA-512 reducido módulo *n*, con el ID del intercambio, la
  época y el participante en cada prueba (no se pueden reutilizar en otro lado).
- SHA-256 en modo contador: semilla pública de la asignación σ.
- Separación de dominio con HKDF: del token se derivan, independientes entre sí,
  el ID de la bóveda, la clave de la bóveda y la credencial de escritura.

No se registran tokens, claves ni resultados en consola, analítica ni mensajes de
error. El resultado descifrado solo vive en memoria mientras se muestra.
