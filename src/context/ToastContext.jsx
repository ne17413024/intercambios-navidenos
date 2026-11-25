import { createContext, useCallback, useMemo, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export const ToastContext = createContext(null);

const ICONOS = { exito: CheckCircle2, error: AlertCircle, info: Info };

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const contador = useRef(0);

  const cerrar = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const mostrar = useCallback(
    (mensaje, tipo = 'info') => {
      const id = ++contador.current;
      setToasts((t) => [...t.slice(-3), { id, mensaje, tipo }]);
      setTimeout(() => cerrar(id), tipo === 'error' ? 6000 : 3800);
    },
    [cerrar],
  );

  const api = useMemo(
    () => ({
      exito: (m) => mostrar(m, 'exito'),
      error: (m) => mostrar(m, 'error'),
      info: (m) => mostrar(m, 'info'),
    }),
    [mostrar],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => {
          const Icono = ICONOS[t.tipo];
          return (
            <div key={t.id} className={`toast toast-${t.tipo}`}>
              <Icono aria-hidden />
              <span>{t.mensaje}</span>
              <button type="button" onClick={() => cerrar(t.id)} aria-label="Cerrar notificación">
                <X size={16} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
