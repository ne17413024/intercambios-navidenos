# 🔐 Diseño de privacidad del sorteo

Este documento explica **cómo** se guardan los resultados sin backend propio ni
Cloud Functions, **qué** se garantiza exactamente y **cuáles son los límites**
honestos del diseño.

---

## 1. La decisión de diseño

Sin un servidor de confianza, alguien tiene que hacer el sorteo en su
navegador. Hay dos caminos:

- **Que lo hagan entre todos los participantes** (red de mezcla y descifrado
  conjunto). Nadie, ni el organizador, puede conocer las parejas, pero **todos**
  tienen que volver a abrir su enlace después de iniciar y nadie ve su resultado
  hasta que el último lo hace. Una versión anterior de esta app funcionaba así, y
  en la práctica resultaba poco práctico.
- **Que lo haga el navegador del organizador** al pulsar *Iniciar sorteo* y
  guarde el resultado de cada persona cifrado para ella. Cada quien ve su
  resultado **de inmediato**, sin esperar a nadie.

La app usa el **segundo** camino. La consecuencia es que **el organizador debe
ser de confianza**: la app nunca le muestra las parejas ni las guarda en claro,
pero alguien con conocimientos técnicos podría modificar su propio navegador para
espiarlas en el momento del sorteo (ver §5).

## 2. Flujo

| Fase | Quién | Qué ocurre |
|---|---|---|
| 0. Preparación | Organizador | Crea el intercambio con los **nombres**. Comparte invitaciones **sin secretos** (`/intercambio/ID/unirse/PID`). |
| 1. Inscripción | Cada participante, en su dispositivo | Genera con `crypto.getRandomValues()` un **token de 256 bits** y un par de claves **P-256**. La privada va en una **bóveda cifrada** (AES-256-GCM) con una clave derivada del token (HKDF); la pública se publica en `registro`. Su enlace privado es `/intercambio/ID/resultado#TOKEN`; el token va en el **fragmento**, que el navegador nunca envía al servidor. |
| 2. Sorteo | Navegador del organizador, al pulsar *Iniciar* | Genera un **desarreglo uniforme** y, para cada participante, cifra el identificador de la persona a la que le regala con la **clave pública de ese participante** (ECDH con una clave efímera de un solo uso + HKDF + AES-256-GCM). En **un solo cambio atómico** guarda los cifrados en `sorteo/ID/resultados/PID` y pasa el intercambio a `sorteo`. La asignación en claro solo existe en memoria durante ese instante. |
| 3. Resultado | Cada participante, cuando quiera | Abre su enlace, descifra la bóveda con el token y con su clave privada descifra **su** resultado, localmente. |

### Algoritmo de asignación

`src/utils/derangement.js` implementa el algoritmo de **Martínez, Panholzer y
Prodinger (2008)** para generar un desarreglo **uniformemente aleatorio** (sin
puntos fijos) en tiempo lineal esperado, sin el método ingenuo de "barajar y
repetir", con aleatoriedad de `crypto.getRandomValues()` sin sesgo de módulo.

Garantías verificadas en `tests/protocolo.test.mjs`:
- nadie se asigna a sí mismo (n = 2…40, 2 000 muestras por tamaño);
- cada persona da y recibe exactamente un regalo;
- distribución uniforme (prueba χ² sobre los 9 desarreglos de n = 4 y los 44 de
  n = 5, y sobre el flujo completo de cifrado y descifrado con n = 4).

## 3. Qué ve cada quien

| Dato | Organizador (usando la app) | Cualquier persona con el ID | Dueño del proyecto Firebase |
|---|---|---|---|
| Nombres de participantes | ✅ | ✅ | ✅ |
| Quién se registró (sí/no) | ✅ | ✅ | ✅ |
| Tokens privados | ❌ nunca existen fuera del dispositivo del participante | ❌ | ❌ |
| Credencial de escritura (derivada del token) | ❌ (`.read` denegado) | ❌ | ✅ (consola) |
| Bóvedas cifradas | ❌ no se pueden listar | solo con el ID secreto, y siguen cifradas | ✅ cifradas |
| Claves públicas y resultados cifrados | ✅ cifrados | ✅ cifrados | ✅ cifrados |
| **Asignaciones** | ❌ la app no las muestra ni las guarda (ver §5.1) | ❌ | ❌ |

## 4. Qué se garantiza

**Contra cualquiera que lea la base de datos** (otros participantes, alguien con
el ID, el dueño del proyecto Firebase): los resultados están cifrados con la
clave pública de cada participante, cuya privada solo existe dentro de su bóveda
(cifrada con su token). Todos los cifrados tienen la misma longitud, así que no
revelan nada del destino. El cifrado está autenticado e incluye el intercambio,
la época y el participante, así que un resultado no se puede copiar a otra
persona ni a otro sorteo, ni alterar sin que se note.

**Contra un participante curioso:** solo puede abrir su propio resultado.

**Contra un organizador que solo usa la app:** no hay ninguna pantalla con las
parejas, y lo que queda guardado son únicamente los cifrados; ni el organizador
puede volver a abrirlos después del sorteo, porque la clave efímera con la que
se cifró cada uno se descarta al instante.

**Reglas de Firebase** (probadas en `tests/reglas.test.mjs` contra el emulador):
solo el creador escribe los resultados, solo **en el mismo cambio** en que inicia
el sorteo, solo para participantes registrados y con formato fijo. Después nadie
puede sobrescribirlos ni borrarlos sueltos (ni el organizador); solo se pueden
borrar todos con un **reinicio controlado**, que incrementa la época e invalida
todos los enlaces. No se puede iniciar sin resultados ni volver a preparación
sin reinicio.

## 5. Límites (léelos)

1. **El organizador debe ser de confianza.** El sorteo se hace en su navegador.
   La app no le muestra ni le guarda las parejas, pero alguien con conocimientos
   técnicos podría modificar su navegador (herramientas de desarrollador) para
   verlas en ese momento, o para elegir una asignación a su gusto. Los
   participantes no pueden detectarlo. Si esto importa en tu grupo, que organice
   alguien que no participe o en quien todos confíen.
2. **Integridad del código desplegado.** Los participantes ejecutan el código que
   sirve el hosting. Quien controla el despliegue podría publicar una versión
   modificada que filtre secretos. Es inevitable en cualquier app web sin servidor
   de confianza (el código es abierto y se puede auditar).
3. **Suplantación al registrarse.** Las invitaciones no son secretas: alguien
   podría abrir la invitación de otra persona antes que ella. **Es detectable**: la
   persona real verá "ya registrado" y avisará; el organizador usa *Liberar* (o
   *Reiniciar*). Por eso la página pide confirmar "Sí, soy …".
4. **Participantes ficticios.** Si el organizador inventa nombres y controla esos
   registros, obtiene la información que tendrían esos participantes. Los
   participantes ven la lista completa de nombres y pueden detectarlo.
5. **Con 2 participantes** el resultado es obvio para todos. La app lo advierte.
6. **Enlace perdido.** Si alguien pierde su enlace después de iniciar, su
   resultado no se puede recuperar (nadie más tiene su clave) y hay que reiniciar.
   Por eso se ofrece "Recordar en este dispositivo" (guarda el token **solo** en el
   `localStorage` del propio participante; se puede desactivar). Ese recuerdo es
   uno por intercambio y por navegador: si dos personas se registran en el mismo
   celular y la misma app, solo queda el enlace de la última.

   **Recuperación por descarte (opcional).** Para no reiniciar, el organizador
   puede pedir a los demás que, desde su enlace, toquen *Ayudar al organizador*:
   su navegador descifra su resultado y guarda en `ayuda/ID/PID` el identificador
   de la persona a la que le regala. Solo lo escriben quienes tienen la sesión de
   ese participante (`sesiones`) y solo lo lee el organizador; se borra al
   reiniciar o eliminar. Con eso el panel deduce los nombres que nadie mencionó y
   propone un reparto sin autoasignaciones (si hay varias formas, cualquiera
   completa un sorteo válido). **Costo:** el organizador conoce el resultado de
   quien lo mande, y un participante podría mandar un dato falso; por eso es
   voluntario y se pide solo cuando hace falta.
7. **El dueño del proyecto Firebase** puede leer las credenciales de escritura, que
   no permiten descifrar nada, pero sí escribir la lista de deseos en nombre de un
   participante.

## 6. Primitivas utilizadas

Solo Web Crypto API, sin dependencias criptográficas externas:

- `crypto.getRandomValues()`: tokens, IDs y el desarreglo (sin sesgo de módulo).
- ECDH P-256 con clave efímera + HKDF-SHA-256 + AES-256-GCM: cifrado de cada
  resultado para su dueño (esquema tipo ECIES).
- AES-256-GCM: bóveda de cada participante.
- Separación de dominio con HKDF: del token se derivan, independientes entre sí,
  el ID de la bóveda, la clave de la bóveda y la credencial de escritura.

No se registran tokens, claves ni resultados en consola, analítica ni mensajes de
error. El resultado descifrado solo vive en memoria mientras se muestra.
