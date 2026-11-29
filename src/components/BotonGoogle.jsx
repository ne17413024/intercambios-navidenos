import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Spinner } from './Cargando.jsx';
import { aceptoTerminos, iniciarConGoogle } from '../services/auth.js';
import { useAuth, useToast } from '../hooks/useAuth.js';
import { mensajeError } from '../utils/errores.js';

// Errores que significan "el usuario cerró o canceló la ventana": no se muestran.
const CANCELACIONES = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'];

function LogoGoogle() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export default function BotonGoogle({ texto = 'Continuar con Google', destino = '/panel', aceptaTerminos = false, antes }) {
  const navigate = useNavigate();
  const toast = useToast();
  const { setPerfil } = useAuth();
  const [cargando, setCargando] = useState(false);

  const entrar = async () => {
    if (antes && antes() === false) return; // p. ej. falta marcar la casilla de términos
    setCargando(true);
    try {
      const { nuevo, perfil } = await iniciarConGoogle({ aceptaTerminos });
      const nombre = perfil.nombre;
      setPerfil(perfil);
      // Sin aceptación, la pantalla "Antes de continuar" se encarga; no se da la bienvenida aún.
      if (aceptoTerminos(perfil)) {
        toast.exito(nuevo ? `¡Bienvenido, ${nombre}! Tu cuenta está lista.` : `¡Qué gusto verte de nuevo, ${nombre}!`);
      }
      navigate(destino, { replace: true });
    } catch (e) {
      if (!CANCELACIONES.includes(e?.code)) toast.error(mensajeError(e, 'No se pudo iniciar sesión con Google.'));
    } finally {
      setCargando(false);
    }
  };

  return (
    <button type="button" className="btn btn-google btn-grande btn-bloque" onClick={entrar} disabled={cargando}>
      {cargando ? <Spinner /> : <LogoGoogle />}
      {texto}
    </button>
  );
}

export function Separador({ texto = 'o' }) {
  return (
    <div className="separador" role="separator">
      <span>{texto}</span>
    </div>
  );
}
