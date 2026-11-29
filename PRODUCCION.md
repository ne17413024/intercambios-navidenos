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

## ⬜ 2. Restringir la API key (Google Cloud)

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
   - *(Cuando se active App Check, agregar **Firebase App Check API**.)*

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

## ⬜ 3. Protección contra enumeración de correos

**Firebase → Authentication → Configuración → Acciones del usuario →**
activa **Protección contra la enumeración de correos electrónicos**. Evita que
alguien averigüe qué correos tienen cuenta (por ejemplo, desde "Recuperar
contraseña").

## ⬜ 4. Correos de Authentication en español

**Firebase → Authentication → Plantillas.**

- Elige el idioma **español** en cada plantilla (sobre todo *Restablecimiento
  de contraseña*).
- Opcional: cambia el nombre del remitente y la dirección de respuesta
  (`sorteosecreto.web@gmail.com`).

## ⬜ 5. App Check con reCAPTCHA

Bloquea peticiones a la base de datos que no vengan de tu sitio (bots,
scripts). Requiere código en `src/firebase/config.js`.

1. Registra el sitio en **reCAPTCHA Enterprise** o **reCAPTCHA v3** y obtén la
   *site key* (es pública).
2. **Firebase → App Check →** registra la app web con esa key.
3. Agregar el código de App Check al proyecto (pendiente) y la variable de la
   site key.
4. Agregar **Firebase App Check API** a las APIs permitidas de la key (paso 2).
5. Primero dejar App Check en modo *monitoreo*; cuando las métricas muestren
   solo tráfico verificado, **aplicar** (*enforce*) en Realtime Database y
   Authentication.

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
