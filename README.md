# 🎄 Intercambios Navideños

Aplicación web para organizar intercambios de regalos con un **sorteo secreto de
verdad**: ni siquiera quien organiza puede saber quién le regala a quién.

- React + Vite (JavaScript), CSS moderno, React Router, Lucide React.
- Firebase Authentication + Realtime Database + Firebase Hosting.
- Criptografía con Web Crypto API. Sin backend propio ni Cloud Functions.

> El diseño criptográfico, sus garantías y sus límites se explican en
> **[SEGURIDAD.md](SEGURIDAD.md)**. Léelo antes de usar la app con tu familia.
>
> Los ajustes de consola para producción (API key, App Check, etc.) están en
> **[PRODUCCION.md](PRODUCCION.md)**.

## ¿Cómo funciona para los usuarios?

1. El organizador crea una cuenta, crea el intercambio y agrega los nombres.
2. Comparte por WhatsApp la **invitación** de cada persona (o el enlace general).
3. Cada participante abre su invitación, confirma su nombre y su teléfono genera
   su **enlace privado** (`/intercambio/ID/resultado#TOKEN`). Debe guardarlo. En
   ese momento su teléfono también baraja la lista cifrada del sorteo.
4. Cuando todos están registrados, el organizador pulsa **Iniciar sorteo**.
5. Cada participante abre su enlace privado **dos veces**, cuando pueda y en
   cualquier orden: su teléfono hace su parte en segundos. **No hace falta que
   coincidan**; la página dice a quién le falta.
6. Cuando el último termina, cada quien pulsa **Descubrir a quién le toca** y ve
   solo su resultado.

---

## 1. Requisitos

- Node.js 18 o superior.
- Una cuenta de Google para Firebase.
- (Solo para pruebas locales) Java 11+ para los emuladores de Firebase.

## 2. Instalar dependencias

```bash
npm install
```

## 3. Crear el proyecto de Firebase

1. Entra a <https://console.firebase.google.com> → **Agregar proyecto**.
2. En **Configuración del proyecto → Tus apps**, registra una **app web** (`</>`).
   Copia los valores de `firebaseConfig`.

## 4. Habilitar Authentication

En **Authentication → Método de acceso**, habilita **dos** proveedores:

- **Correo electrónico/contraseña** (para organizadores).
- **Anónimo** (para participantes: no necesitan cuenta; la sesión anónima solo
  sirve para que las reglas verifiquen quién escribe cada paso del sorteo).

Opcional: en **Authentication → Plantillas** pon el correo de recuperación en español.

## 5. Crear Realtime Database

1. **Realtime Database → Crear base de datos**. Elige la ubicación.
2. Empieza en **modo bloqueado**. Las reglas reales se publican en el paso 6.
3. Copia la URL de la base de datos (p. ej. `https://tu-proyecto-default-rtdb.firebaseio.com`).

## 6. Configurar las reglas de seguridad

Las reglas están en [`database.rules.json`](database.rules.json). No hay ninguna
regla abierta (`".read": true` o `".write": true`).

```bash
npx firebase login
cp .firebaserc.example .firebaserc
# Edita .firebaserc y cambia "TU-PROYECTO-FIREBASE" por el ID de tu proyecto
npx firebase deploy --only database
```

`.firebaserc` está en `.gitignore`: cada quien usa su propio proyecto de
Firebase y nunca se sube al repositorio.

### Estructura de datos y permisos

| Nodo | Contenido | Lectura | Escritura |
|---|---|---|---|
| `usuarios/{uid}` | Perfil (nombre, correo) | El propio usuario | El propio usuario (no anónimo) |
| `intercambios/{id}` | Nombre, fecha, presupuesto, estado, época, `owner` | Quien conozca el ID; listado solo con consulta `owner == uid` | Solo el creador |
| `participantes/{id}/{pid}` | Nombre y posición en la lista | Quien conozca el ID | Solo el creador y **solo en preparación** |
| `intercambios/{id}/ideas` | Ideas de regalo del organizador (enlaces http/https, máx. 8, opcional) | Quien conozca el ID | Solo el creador |
| `deseos/{id}/{pid}` | Lista de deseos del participante (enlaces http/https, máx. 8, opcional) | Quien conozca el ID (se lee completa para no revelar a quién le regalas) | El participante desde su enlace privado, en cualquier etapa; el creador solo puede borrarla |
| `registro/{id}/{pid}` | Claves públicas del participante (grupo con su prueba, y DC) | Quien conozca el ID | El participante (una vez); el creador solo puede borrar |
| `secretos/{id}/{pid}` | Credencial de escritura derivada del token | **Nadie** | Al registrarse; el creador solo puede borrar |
| `sesiones/{id}/{pid}/{uid}` | Vincula un dispositivo al participante | **Nadie** | Solo quien presenta la credencial correcta |
| `bovedas/{id}/{idSecreto}` | Claves privadas **cifradas** con el token | Solo con el ID exacto (no se puede listar) | Una sola vez |
| `cadena/{id}/…` | Pasos de la cadena de mezcla (listas cifradas) y quién hizo cada uno | Quien conozca el ID | Cada participante agrega su paso una vez; el creador solo puede vaciarla en preparación |
| `sorteo/{id}/…` | Partes de descifrado, vectores DC (todo cifrado), marcas de progreso, alertas | Quien conozca el ID | Cada paso, solo su autor y una sola vez; el creador solo puede borrarlo todo |

## 7. Variables de entorno

Copia la plantilla y llénala con los valores de tu app web (son públicos;
la protección está en las reglas y el cifrado):

```bash
cp .env.example .env
```

```ini
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=tu-proyecto.firebaseapp.com
VITE_FIREBASE_DATABASE_URL=https://tu-proyecto-default-rtdb.firebaseio.com
VITE_FIREBASE_PROJECT_ID=tu-proyecto
VITE_FIREBASE_STORAGE_BUCKET=tu-proyecto.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
# "true" solo para desarrollo con emuladores locales
VITE_USAR_EMULADORES=false
```

`.env` está en `.gitignore` y nunca se sube al repositorio; solo se sube la
plantilla vacía `.env.example`.

## 8. Ejecutar localmente

```bash
npm run dev
```

Abre <http://localhost:5173>.

**Sin tocar tu proyecto real** (con emuladores, requiere Java):

```bash
npm run emuladores          # terminal 1
# en .env: VITE_USAR_EMULADORES=true
npm run dev                 # terminal 2
```

Para simular varios participantes en una misma computadora, usa ventanas de
incógnito o navegadores distintos (cada uno tiene su propia sesión).

## 9. Pruebas

```bash
npm run test:crypto   # algoritmo de desarreglo y protocolo criptográfico completo
npm run test:reglas   # reglas de seguridad contra el emulador de Realtime Database
npm run test:e2e      # flujo completo con varios "dispositivos" y emuladores Auth + DB
npm test              # las tres
```

## 10. Desplegar en Firebase Hosting

```bash
npm run build
npx firebase deploy          # publica reglas + hosting
```

`firebase.json` ya incluye la reescritura para React Router y cabeceras como
`Referrer-Policy: strict-origin` (solo se envía el dominio, nunca la ruta; así
funciona la restricción de la API key por sitio web). El dominio `*.web.app` queda autorizado en
Authentication automáticamente. Si usas un dominio propio, agrégalo en
**Authentication → Configuración → Dominios autorizados**.

## Estructura del proyecto

```
src/
  components/   Componentes visuales reutilizables (formularios, diálogos, nieve…)
  context/      Sesión (AuthContext) y notificaciones (ToastContext)
  firebase/     Inicialización de Firebase
  hooks/        useAuth, useTiempoReal, useCeremonia
  layouts/      Plantillas: app, autenticación, participante
  pages/        Las 10 pantallas
  services/     auth, intercambios (organizador), participacion, protocolo, cripto
  styles/       CSS global y de páginas
  utils/        desarreglo, aleatoriedad, validación, formato, estados, errores
tests/          Pruebas del protocolo, de las reglas y de extremo a extremo
```

## Aviso de privacidad y términos

Las páginas `/privacidad` y `/terminos` muestran el nombre y el correo de quien
opera el sitio, tomados de `VITE_RESPONSABLE_NOMBRE`, `VITE_CONTACTO_EMAIL` y (opcional)
`VITE_RESPONSABLE_DOMICILIO`
(en `.env`, o como *Variables* de GitHub Actions para el despliegue). Si montas
tu propia copia, pon **tus** datos y revisa que el texto describa tu
instalación (proveedores, ubicación de servidores, etc.).

## Licencia

[MIT](LICENSE) © 2026 Natanael Jaime Janacua Elias
