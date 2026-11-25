import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Spinner } from './Cargando.jsx';

/**
 * Diálogo de confirmación. Si se indica `textoConfirmacion`, el usuario debe
 * escribirlo para habilitar la acción (para operaciones irreversibles).
 */
export default function ConfirmarDialogo({
  abierto,
  titulo,
  children,
  textoBoton = 'Confirmar',
  tono = 'peligro',
  textoConfirmacion,
  onConfirmar,
  onCancelar,
}) {
  const [escrito, setEscrito] = useState('');
  const [procesando, setProcesando] = useState(false);

  useEffect(() => {
    if (!abierto) {
      setEscrito('');
      setProcesando(false);
      return undefined;
    }
    const alTeclear = (e) => e.key === 'Escape' && !procesando && onCancelar();
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [abierto, procesando, onCancelar]);

  if (!abierto) return null;
  const habilitado = !textoConfirmacion || escrito.trim() === textoConfirmacion;

  const confirmar = async () => {
    setProcesando(true);
    try {
      await onConfirmar();
    } finally {
      setProcesando(false);
    }
  };

  return (
    <div className="modal-fondo" onMouseDown={(e) => e.target === e.currentTarget && !procesando && onCancelar()}>
      <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="modal-titulo">
        <div className={`modal-icono ${tono === 'oro' ? 'oro' : ''}`}>
          <AlertTriangle />
        </div>
        <h3 id="modal-titulo">{titulo}</h3>
        <div className="texto-suave">{children}</div>
        {textoConfirmacion && (
          <div className="campo" style={{ marginTop: '1rem' }}>
            <label htmlFor="confirmacion">
              Escribe <strong>{textoConfirmacion}</strong> para confirmar
            </label>
            <input
              id="confirmacion"
              className="entrada"
              value={escrito}
              onChange={(e) => setEscrito(e.target.value)}
              autoComplete="off"
              autoFocus
            />
          </div>
        )}
        <div className="modal-acciones">
          <button type="button" className="btn btn-secundario" onClick={onCancelar} disabled={procesando}>
            Cancelar
          </button>
          <button
            type="button"
            className={`btn ${tono === 'oro' ? 'btn-primario' : 'btn-rojo'}`}
            onClick={confirmar}
            disabled={!habilitado || procesando}
          >
            {procesando && <Spinner />}
            {textoBoton}
          </button>
        </div>
      </div>
    </div>
  );
}
