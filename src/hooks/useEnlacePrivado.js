import { useCallback, useEffect, useState } from 'react';
import { useTiempoReal } from './useTiempoReal.js';
import { abrirEnlacePrivado, descubrirResultado } from '../services/participacion.js';
import { ordenarParticipantes } from '../services/protocolo.js';
import { mensajeError } from '../utils/errores.js';

/**
 * Página privada del participante: abre la bóveda con el token y escucha su
 * resultado cifrado. En cuanto el organizador inicia el sorteo, el resultado
 * ya está disponible; no hay que esperar a nadie.
 */
export function useEnlacePrivado(id, token) {
  const [boveda, setBoveda] = useState(null);
  const [errorApertura, setErrorApertura] = useState(null);

  useEffect(() => {
    let activo = true;
    setBoveda(null);
    setErrorApertura(null);
    abrirEnlacePrivado(id, token)
      .then((b) => activo && setBoveda(b))
      .catch((e) => activo && setErrorApertura(mensajeError(e, 'No se pudo abrir tu enlace privado.')));
    return () => {
      activo = false;
    };
  }, [id, token]);

  const listo = Boolean(boveda);
  const intercambio = useTiempoReal(listo ? `intercambios/${id}` : null);
  const participantes = useTiempoReal(listo ? `participantes/${id}` : null);
  const registro = useTiempoReal(listo ? `registro/${id}` : null);
  const resultado = useTiempoReal(listo ? `sorteo/${id}/resultados/${boveda.pid}` : null);

  const cargandoDatos = [intercambio, participantes, registro, resultado].some((x) => x.cargando);
  const orden = ordenarParticipantes(participantes.datos);
  const registrados = orden.filter((p) => registro.datos?.[p.pid]).length;

  let etapa = 'inscripcion';
  if (intercambio.datos?.estado === 'sorteo') etapa = resultado.datos ? 'listo' : 'sinResultado';

  const descubrir = useCallback(async () => {
    const pid = await descubrirResultado(id, boveda, resultado.datos);
    const persona = orden.find((p) => p.pid === pid);
    if (!persona) throw new Error('Resultado inválido');
    return { pid: persona.pid, nombre: persona.nombre };
  }, [id, boveda, resultado.datos, orden]);

  const errorDatos = [intercambio, participantes].find((x) => x.error)?.error;

  return {
    boveda,
    errorApertura: errorApertura || (errorDatos ? mensajeError(errorDatos) : null),
    cargando: !errorApertura && (!boveda || cargandoDatos),
    intercambio: intercambio.datos,
    orden,
    n: orden.length,
    registrados,
    etapa,
    descubrir,
  };
}
