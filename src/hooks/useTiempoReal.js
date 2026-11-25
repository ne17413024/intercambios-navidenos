import { useEffect, useState } from 'react';
import { escuchar } from '../services/intercambios.js';

/**
 * Suscribe a una ruta de Realtime Database.
 * Devuelve { datos, cargando, error }. Con ruta null no hace nada.
 */
export function useTiempoReal(ruta) {
  const [estado, setEstado] = useState({ datos: null, cargando: Boolean(ruta), error: null });

  useEffect(() => {
    if (!ruta) {
      setEstado({ datos: null, cargando: false, error: null });
      return undefined;
    }
    setEstado((e) => ({ ...e, cargando: true }));
    return escuchar(
      ruta,
      (datos) => setEstado({ datos, cargando: false, error: null }),
      (error) => setEstado({ datos: null, cargando: false, error }),
    );
  }, [ruta]);

  return estado;
}
