import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTiempoReal } from './useTiempoReal.js';
import {
  abrirEnlacePrivado,
  avanzarCeremonia,
  descubrirResultado,
  etapaCeremonia,
} from '../services/participacion.js';
import { mensajeError } from '../utils/errores.js';

/**
 * Orquesta la página privada del participante: abre la bóveda con el token,
 * escucha el progreso público y ejecuta automáticamente los pasos que le
 * corresponden mientras la página esté abierta.
 */
export function useCeremonia(id, token) {
  const [boveda, setBoveda] = useState(null);
  const [errorApertura, setErrorApertura] = useState(null);
  const [trabajando, setTrabajando] = useState(false);
  const [errorPaso, setErrorPaso] = useState(null);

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
  const enCadena = useTiempoReal(listo ? `cadena/${id}/de` : null);
  const marcas = useTiempoReal(listo ? `sorteo/${id}/marcas` : null);
  const alertas = useTiempoReal(listo ? `sorteo/${id}/alertas` : null);

  const cargandoDatos = [intercambio, participantes, registro, enCadena, marcas, alertas].some((x) => x.cargando);

  const estado = useMemo(() => {
    if (!boveda || cargandoDatos) return null;
    const base = {
      intercambio: intercambio.datos,
      participantes: participantes.datos,
      registro: registro.datos,
      enCadena: enCadena.datos,
      marcas: marcas.datos,
      alertas: alertas.datos,
    };
    return { ...base, ...etapaCeremonia(base, boveda.pid) };
  }, [boveda, cargandoDatos, intercambio.datos, participantes.datos, registro.datos, enCadena.datos, marcas.datos, alertas.datos]);

  // Ejecución serializada de pasos: nunca dos a la vez, y se repite si llegan
  // cambios mientras se trabaja.
  const enCurso = useRef(false);
  const repetir = useRef(false);
  const ultimoEstado = useRef(null);
  ultimoEstado.current = estado;

  const ejecutar = useCallback(async () => {
    if (enCurso.current) {
      repetir.current = true;
      return;
    }
    enCurso.current = true;
    try {
      do {
        repetir.current = false;
        const e = ultimoEstado.current;
        if (!e || !boveda) break;
        setTrabajando(true);
        await avanzarCeremonia(id, boveda, e);
      } while (repetir.current);
      setErrorPaso(null);
    } catch (e) {
      setErrorPaso(mensajeError(e, 'Hubo un problema de conexión. Reintentando…'));
      setTimeout(() => ejecutar(), 4000);
    } finally {
      enCurso.current = false;
      setTrabajando(false);
    }
  }, [id, boveda]);

  useEffect(() => {
    if (!estado) return;
    const sinBarajar = estado.enCadena?.[boveda?.pid] === undefined;
    if (['cadena', 'partes', 'sellado'].includes(estado.etapa) || (estado.etapa === 'inscripcion' && sinBarajar)) ejecutar();
  }, [estado, ejecutar, boveda]);

  const descubrir = useCallback(async () => {
    const pid = await descubrirResultado(id, boveda);
    const persona = estado.orden.find((p) => p.pid === pid);
    if (!persona) throw new Error('Resultado inválido');
    return { pid: persona.pid, nombre: persona.nombre };
  }, [id, boveda, estado]);

  const errorDatos = [intercambio, participantes].find((x) => x.error)?.error;

  return {
    boveda,
    errorApertura: errorApertura || (errorDatos ? mensajeError(errorDatos) : null),
    cargando: !errorApertura && (!boveda || cargandoDatos),
    estado,
    trabajando,
    errorPaso,
    descubrir,
  };
}
