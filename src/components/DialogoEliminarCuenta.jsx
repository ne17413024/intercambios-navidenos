import { useEffect, useState } from 'react';
import { Trash2, Lock } from 'lucide-react';
import Campo from './Campo.jsx';
import { Spinner } from './Cargando.jsx';
import { eliminarCuenta, tieneContrasena } from '../services/auth.js';
import { mensajeError } from '../utils/errores.js';

const PALABRA = 'ELIMINAR';
const CANCELACIONES = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'];

export default function DialogoEliminarCuenta({ abierto, usuario, onCancelar, onEliminada }) {
  const [escrito, setEscrito] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [procesando, setProcesando] = useState(false);
  const conContrasena = tieneContrasena(usuario);

  useEffect(() => {
    if (!abierto) {
      setEscrito('');
      setPassword('');
      setError(null);
      setProcesando(false);
      return undefined;
    }
    const alTeclear = (e) => e.key === 'Escape' && !procesando && onCancelar();
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [abierto, procesando, onCancelar]);

  if (!abierto) return null;
  const habilitado = escrito.trim().toUpperCase() === PALABRA && (!conContrasena || password.length > 0);

  const confirmar = async (e) => {
    e.preventDefault();
    if (!habilitado) return;
    setProcesando(true);
    setError(null);
    try {
      const cantidad = await eliminarCuenta({ password });
      onEliminada(cantidad);
    } catch (err) {
      if (CANCELACIONES.includes(err?.code)) {
        setError('Cancelaste la confirmación con Google. Tu cuenta no se eliminó.');
      } else if (['auth/invalid-credential', 'auth/wrong-password', 'auth/invalid-login-credentials'].includes(err?.code)) {
        setError('La contraseña es incorrecta.');
      } else {
        const base = mensajeError(err, 'No se pudo eliminar la cuenta.');
        // Detalle técnico (paso y código), sin datos personales, para diagnosticar.
        const codigo = err?.code || err?.name || 'desconocido';
        setError(`${base} [paso: ${err?.paso || 'desconocido'} · ${codigo}]`);
      }
      setProcesando(false);
    }
  };

  return (
    <div className="modal-fondo" onMouseDown={(e) => e.target === e.currentTarget && !procesando && onCancelar()}>
      <form className="modal" role="alertdialog" aria-modal="true" aria-labelledby="titulo-eliminar" onSubmit={confirmar}>
        <div className="modal-icono">
          <Trash2 />
        </div>
        <h3 id="titulo-eliminar">¿Eliminar tu cuenta definitivamente?</h3>
        <div className="texto-suave pila" style={{ gap: '0.6rem' }}>
          <p style={{ margin: 0 }}>Se borrarán para siempre:</p>
          <ul className="lista-eliminar">
            <li>Tu cuenta y tu perfil.</li>
            <li>
              <strong>Todos los intercambios que creaste</strong>, con sus participantes, enlaces privados y sorteos. Los
              participantes ya no podrán ver su resultado.
            </li>
          </ul>
          <p style={{ margin: 0 }}>
            <strong>Esta acción no se puede deshacer.</strong>
          </p>
        </div>

        <div className="pila" style={{ marginTop: '1.1rem', gap: '0.85rem' }}>
          <Campo
            etiqueta={
              <>
                Escribe <strong>{PALABRA}</strong> para confirmar
              </>
            }
            value={escrito}
            onChange={(e) => setEscrito(e.target.value)}
            autoComplete="off"
            autoFocus
          />
          {conContrasena ? (
            <Campo
              etiqueta="Tu contraseña"
              tipo="password"
              icono={Lock}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError(null);
              }}
              autoComplete="current-password"
            />
          ) : (
            <p className="ayuda-chica" style={{ margin: 0 }}>
              Por seguridad, Google te pedirá confirmar tu cuenta.
            </p>
          )}
          {error && (
            <p className="error-campo" role="alert" style={{ margin: 0 }}>
              {error}
            </p>
          )}
        </div>

        <div className="modal-acciones">
          <button type="button" className="btn btn-secundario" onClick={onCancelar} disabled={procesando}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-rojo" disabled={!habilitado || procesando}>
            {procesando ? <Spinner /> : <Trash2 />}
            {procesando ? 'Eliminando…' : 'Eliminar mi cuenta'}
          </button>
        </div>
      </form>
    </div>
  );
}
