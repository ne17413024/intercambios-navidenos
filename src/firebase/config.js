import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, browserLocalPersistence, setPersistence } from 'firebase/auth';
import { getDatabase, connectDatabaseEmulator } from 'firebase/database';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';

// En Vite se usa import.meta.env; en las pruebas de Node, process.env.
const env = import.meta.env ?? globalThis.process?.env ?? {};

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: env.VITE_FIREBASE_DATABASE_URL,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

export const configuracionCompleta = Boolean(firebaseConfig.apiKey && firebaseConfig.databaseURL);

export const app = initializeApp(
  configuracionCompleta
    ? firebaseConfig
    : { apiKey: 'sin-configurar', projectId: 'demo-intercambios', databaseURL: 'https://demo-intercambios.firebaseio.com' },
);

export const auth = getAuth(app);
auth.languageCode = 'es';
setPersistence(auth, browserLocalPersistence).catch(() => {});

export const db = getDatabase(app);

const usarEmuladores = env.VITE_USAR_EMULADORES === 'true';

if (usarEmuladores) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectDatabaseEmulator(db, '127.0.0.1', 9000);
}

// App Check (reCAPTCHA Enterprise): demuestra a Firebase que las peticiones
// vienen de este sitio y no de un script. Solo se activa si hay site key
// (es pública) y no se usan emuladores. Ver PRODUCCION.md, paso 5.
const siteKeyRecaptcha = env.VITE_RECAPTCHA_SITE_KEY;
if (siteKeyRecaptcha && configuracionCompleta && !usarEmuladores && typeof window !== 'undefined') {
  // En `npm run dev` usa un token de depuración: la consola del navegador lo
  // muestra y se registra en Firebase → App Check → Administrar tokens de depuración.
  if (env.DEV) globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(siteKeyRecaptcha),
    isTokenAutoRefreshEnabled: true,
  });
}
