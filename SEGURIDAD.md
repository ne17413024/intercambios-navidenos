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

## 2. La solución: un sorteo distribuido entre los participantes

El sorteo lo realizan **juntos los navegadores de los participantes** mediante
dos técnicas clásicas de criptografía:

1. una **red de mezcla** (*mixnet* de descifrado, tipo Chaum) para crear
   seudónimos anónimos, y
2. una **DC-net** (red de "cenas de criptógrafos") con ranuras reservadas para
   entregar cada resultado sin revelar quién lo escribió.

### Flujo

| Fase | Quién | Qué ocurre |
|---|---|---|
| 0. Preparación | Organizador | Crea el intercambio con los **nombres**. Comparte invitaciones **sin secretos** (`/intercambio/ID/unirse/PID`). |
| 1. Registro | Cada participante, en su dispositivo | Genera con `crypto.getRandomValues()` un **token de 256 bits** y dos pares de claves P-256: **mezcla** (pública, asociada a su nombre) y **seudónimo** (secreta). Las claves privadas se guardan en una **bóveda cifrada** (AES-256-GCM) con una clave derivada del token (HKDF). Su enlace privado es `/intercambio/ID/resultado#TOKEN`; el token va en el **fragmento**, que el navegador nunca envía al servidor. |
| 2. Inicio | Organizador | Cierra la inscripción. Las reglas bloquean la lista de participantes. |
| 3. Entradas | Cada participante | Envía su clave pública de seudónimo envuelta en una **cebolla** cifrada (ECIES) con las claves de mezcla de todos, en orden inverso. |
| 4. Mezcla | Por turnos | El participante *i* quita **su** capa a todas las entradas, verifica tamaños, autenticidad y que no haya duplicados, y las **baraja** con aleatoriedad criptográfica. El último publica la lista final de seudónimos y un **desarreglo** aleatorio σ (el seudónimo en la posición *k* le regala al de σ(*k*)). |
| 5. Sellado | Cada participante | Verifica que **su** seudónimo esté en la lista final. Cifra su identificador con una clave ECDH entre **su** seudónimo y el de **quien le regala**, y lo coloca en la ranura de ese seudónimo dentro de un vector enmascarado con rellenos compartidos por pares (DC-net). |
| 6. Revelación | Cada participante | Combina (XOR) los vectores de todos: los rellenos se cancelan y aparecen los sellos. Solo puede abrir **su** ranura, y lo hace **localmente**. |

Todos los pasos 3–5 son automáticos: basta con que cada participante tenga abierta
su página privada. Lo ideal es hacerlo "en ceremonia", todos a la vez (p. ej.
avisando en el grupo de WhatsApp); si alguien tarda, el resto espera.

### Algoritmo de asignación

`src/utils/derangement.js` implementa el algoritmo de **Martínez, Panholzer y
Prodinger (2008)** para generar un desarreglo **uniformemente aleatorio** (sin
puntos fijos) en tiempo lineal esperado, sin el método ingenuo de "barajar y
repetir". Como las posiciones finales ya están barajadas por todos los
mezcladores, la asignación resultante es uniforme sobre todos los desarreglos
posibles mientras al menos un mezclador sea honesto.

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
| Seudónimos, cebollas, vectores DC | ✅ cifrados | ✅ cifrados | ✅ cifrados |
| **Asignaciones** | ❌ | ❌ | ❌ |

## 4. Qué se garantiza

**Contra un organizador pasivo** (que lee todo lo que las reglas le permiten,
o incluso todo Firebase): no puede conocer ninguna asignación. Para relacionar un
seudónimo con una persona tendría que conocer las permutaciones secretas de
**todos** los mezcladores.

**Contra un organizador que además participa en el intercambio:** solo conoce su
propia asignación, como cualquier otro participante. Las parejas de los demás
quedan ocultas mientras al menos otro participante sea honesto.

**Contra manipulaciones activas** (alterar, duplicar o sustituir entradas,
publicar un σ inválido, alterar vectores): cada participante honesto verifica su
parte. Cualquier inconsistencia **detiene el sorteo antes de revelar nada** y se
muestra una alerta; el organizador debe reiniciarlo. Los sellos están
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
6. **Disponibilidad.** El sorteo necesita que todos abran su enlace (la mezcla es
   secuencial). Si alguien pierde su enlace después de iniciar, hay que reiniciar.
   Por eso se ofrece "Recordar en este dispositivo" (guarda el token **solo** en el
   `localStorage` del propio participante; se puede desactivar).
7. **El dueño del proyecto Firebase** puede leer las credenciales de escritura, que
   no permiten descifrar nada pero sí escribir en nombre de un participante. Cualquier
   manipulación activa así sería detectada por las verificaciones del punto 4.

## 6. Primitivas utilizadas (Web Crypto API)

- `crypto.getRandomValues()`: tokens, IDs, barajado y desarreglo (sin sesgo de módulo).
- ECDH P-256 + HKDF-SHA-256 + AES-256-GCM: cebollas (ECIES), sellos y bóveda.
- AES-256-CTR: generación de rellenos de la DC-net.
- Separación de dominio con HKDF: del token se derivan, independientes entre sí,
  el ID de la bóveda, la clave de la bóveda y la credencial de escritura.

No se registran tokens, claves ni resultados en consola, analítica ni mensajes de
error. El resultado descifrado solo vive en memoria mientras se muestra.
