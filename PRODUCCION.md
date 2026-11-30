# 🚀 Puesta en producción: pasos en las consolas

Lista de ajustes que **no viven en el código** y se hacen a mano en Firebase y
Google Cloud antes de abrir la app al público. Si montas tu propia copia,
cambia los dominios y el ID del proyecto por los tuyos.

Ejemplos de este documento:

| Dato | Valor en la instancia original |
|---|---|
| Sitio | `https://sorteo-secreto.netlify.app` |
| Proyecto de Firebase | `intercambios-app-18dba` |

Estado: ✅ hecho · ⬜ pendiente

---

## ✅ 1. Dominios autorizados (Firebase Authentication)

**Firebase → Authentication → Configuración → Dominios autorizados.**

| Dominio | ¿Dejarlo? | Motivo |
|---|---|---|
| `localhost` | Sí | Desarrollo local (`npm run dev`). |
| `sorteo-secreto.netlify.app` | Sí | El sitio real. |
| `TU-PROYECTO.firebaseapp.com` | **Sí, nunca quitarlo** | Ahí corre la ventana de "Iniciar con Google". |
| `TU-PROYECTO.web.app` | Opcional | Solo si usas Firebase Hosting. |

Si usas dominio propio, agrégalo aquí.

## ✅ 2. Restringir la API key (Google Cloud)

La API key web de Firebase es pública (va dentro del JavaScript del sitio). Restringirla
evita que otros sitios o scripts la usen con tu proyecto.

> **Requisito (ya resuelto en el código):** la app usa
> `Referrer-Policy: strict-origin` (en `index.html`, `netlify.toml` y
> `firebase.json`). Con `no-referrer` el navegador no envía el origen y una key
> restringida por sitio web **rompería el inicio de sesión**. `strict-origin`
> envía solo el dominio, nunca la ruta ni el `#token`.

1. **Ubica la key:** Firebase → ⚙️ Configuración del proyecto → General →
   *Clave de API web* (empieza con `AIza…`). Solo para compararla.
2. **console.cloud.google.com** → elige el proyecto → **APIs y servicios →
   Credenciales** → abre la key que coincide (suele llamarse *Browser key (auto
   created by Firebase)*).
3. **Restricciones de aplicación → Sitios web**, agrega:
   ```
   https://sorteo-secreto.netlify.app/*
   https://TU-PROYECTO.firebaseapp.com/*
   http://localhost:5173/*
   ```
   ⚠️ El de `firebaseapp.com` es **obligatorio**: la ventana de Google Sign-In
   corre en ese dominio con la misma key.
4. **Restricciones de API → Restringir clave**, marca solo:
   - **Identity Toolkit API** (inicio de sesión, registro, recuperar contraseña)
   - **Token Service API** (mantener la sesión)
   - **Firebase App Check API** (tokens de App Check)

   Realtime Database no usa la key; no hace falta marcarla.
5. **Guardar.** Tarda hasta 5 minutos en aplicarse.

**Probar después**, en el sitio real:

- [ ] Iniciar sesión con correo
- [ ] Iniciar sesión con Google
- [ ] Abrir una invitación como participante (sesión anónima)
- [ ] Crear un intercambio

**Si algo falla** (errores como `API_KEY_HTTP_REFERRER_BLOCKED` o
`requests-from-referer-…-are-blocked`): falta un dominio en el paso 3. Para
salir del paso rápido, vuelve la restricción de aplicación a *Ninguna*.

## ✅ 3. Protección contra enumeración de correos

**Firebase → Authentication → Configuración → Acciones del usuario →**
activa **Protección contra la enumeración de correos electrónicos**. Evita que
alguien averigüe qué correos tienen cuenta (por ejemplo, desde "Recuperar
contraseña").

## ✅ 4. Correos de Authentication en español

**Firebase → Authentication → Plantillas.**

- Elige el idioma **español** en cada plantilla (sobre todo *Restablecimiento
  de contraseña*).
- Opcional: cambia el nombre del remitente y la dirección de respuesta
  (`sorteosecreto.web@gmail.com`).

## ✅ 5. App Check con reCAPTCHA Enterprise (aplicado en Realtime Database y Authentication)

Bloquea peticiones a la base de datos y a Auth que no vengan de tu sitio (bots,
scripts). **El código ya está** en `src/firebase/config.js`: se activa solo
cuando existe la variable `VITE_RECAPTCHA_SITE_KEY`. La CSP ya permite los
dominios de reCAPTCHA.

1. **Google Cloud → Seguridad → reCAPTCHA** (habilita la API *reCAPTCHA
   Enterprise* si lo pide) → **Crear clave**:
   - Tipo de aplicación: **Sitio web**.
   - Dominios: `sorteo-secreto.netlify.app` y `localhost`.
   - **No** marques "usar desafío de casilla" (debe ser por puntuación).
   - Copia el **ID de la clave** (site key, es pública).
2. **Firebase → App Check → Apps →** tu app web → **reCAPTCHA Enterprise** →
   pega la site key → Guardar.
3. **GitHub → Settings → Secrets and variables → Actions → Variables →**
   crea `VITE_RECAPTCHA_SITE_KEY` con la site key. (Para `npm run dev`, ponla
   también en tu `.env`.) El siguiente deploy ya manda los tokens.
4. Agrega **Firebase App Check API** a las APIs permitidas de la key (paso 2).
5. **No apliques todavía.** Deja App Check en *monitoreo* unos días. En
   Firebase → App Check → APIs, cuando *Realtime Database* y *Authentication*
   muestren casi todo como **verificado**, pulsa **Aplicar** en cada una.

**Desarrollo local:** con la site key en `.env`, `npm run dev` imprime en la
consola del navegador un *token de depuración*. Regístralo en Firebase → App
Check → ⋮ → *Administrar tokens de depuración*, o las peticiones locales
fallarán cuando ya esté aplicado. Los emuladores no usan App Check.

## ✅ Content-Security-Policy

Está en `netlify.toml` y `firebase.json`. Solo permite Firebase (Auth, Realtime
Database), Google Sign-In, reCAPTCHA y Google Fonts. Si agregas otro servicio
externo (analítica, imágenes de otro sitio…), añade su dominio en **ambos**
archivos o el navegador lo bloqueará (se ve en la consola como
`Refused to … because it violates the Content Security Policy`).

## ⬜ 6. Límites del plan gratuito (Spark)

- Realtime Database en Spark: **100 conexiones simultáneas**, 1 GB guardado,
  10 GB/mes de descarga. Cada participante con su enlace abierto es una
  conexión.
- Si se necesita más: pasar a **Blaze** y crear una **alerta de presupuesto**
  en Google Cloud → Facturación → Presupuestos y alertas.

## Publicar las reglas de la base de datos

El CI **no** publica `database.rules.json`. Cada vez que cambie, publícalo
**antes** de desplegar la app:

- Con la CLI: `npx firebase deploy --only database` (requiere `firebase login`).
- O a mano: Firebase → Realtime Database → Reglas → pegar el contenido →
  **Publicar**.
