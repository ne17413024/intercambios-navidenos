import { useState } from 'react';
import { LogOut } from 'lucide-react';
import LayoutAuth from '../layouts/LayoutAuth.jsx';
import CasillaTerminos from '../components/CasillaTerminos.jsx';
import { Spinner } from '../components/Cargando.jsx';
import { aceptarTerminos, rechazarTerminos } from '../services/auth.js';
import { useAuth, useToast } from '../hooks/useAuth.js';
import { mensajeError } from '../utils/errores.js';

/**
 * Se muestra a un organizador con sesión que aún no aceptó la versión vigente
 * de los términos (cuenta nueva desde "Iniciar sesión con Google", cuentas
 * anteriores a los términos o cuando estos cambian). No deja pasar sin aceptar.
 */
export default function AceptarTerminos() {
  const toast = useToast();
  const { perfil, setPerfil } = useAuth();
  const [marcada, setMarcada] = useState(false);
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const renovacion = Boolean(perfil?.aceptacion);

  const rechazar = async () => {
    setEnviando(true);
    try {
      const r = await rechazarTerminos();
      toast.info(r === 'eliminada' ? 'No se creó tu cuenta ni se guardaron tus datos.' : 'Cerraste sesión.');
    } catch {
      setEnviando(false);
    }
  };

  const aceptar = async () => {
    if (!marcada) {
      setError('Marca la casilla para continuar.');
      return;
    }
    setEnviando(true);
    try {
      setPerfil(await aceptarTerminos());
    } catch (e) {
      toast.error(mensajeError(e, 'No se pudo guardar tu aceptación. Intenta de nuevo.'));
      setEnviando(false);
    }
  };

  return (
    <LayoutAuth
      titulo={renovacion ? 'Actualizamos nuestros términos' : 'Antes de continuar'}
      subtitulo={
        renovacion
          ? 'Para seguir usando tu cuenta, revisa y acepta la nueva versión.'
          : 'Para usar tu cuenta y organizar intercambios necesitas aceptar los términos y el aviso de privacidad.'
      }
      avisoLegal={false}
    >
      <div className="pila">
        <CasillaTerminos
          marcada={marcada}
          onChange={(v) => {
            setMarcada(v);
            setError(null);
          }}
          error={error}
        />
        <button type="button" className="btn btn-rojo btn-grande btn-bloque" onClick={aceptar} disabled={enviando}>
          {enviando && <Spinner />} Aceptar y continuar
        </button>
        <button type="button" className="btn btn-fantasma btn-bloque" onClick={rechazar} disabled={enviando}>
          <LogOut /> No acepto, cerrar sesión
        </button>
      </div>
    </LayoutAuth>
  );
}
