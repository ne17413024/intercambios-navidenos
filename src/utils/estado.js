import { diasRestantes } from './formato.js';

/**
 * Estado visible de un intercambio, calculado SOLO con datos públicos:
 * fase guardada, número de participantes y marcadores de progreso.
 */
export function estadoVisible(intercambio, nParticipantes, marcas, alertas) {
  if (!intercambio) return 'preparacion';
  if (alertas && Object.keys(alertas).length) return 'alerta';
  if (intercambio.estado === 'preparacion') return 'preparacion';
  const sellos = Object.values(marcas || {}).filter((m) => m?.dc).length;
  if (nParticipantes > 0 && sellos >= nParticipantes) {
    const dias = diasRestantes(intercambio.fecha);
    return dias !== null && dias < 0 ? 'finalizado' : 'realizado';
  }
  return 'curso';
}

export const ETIQUETAS_ESTADO = {
  preparacion: 'En preparación',
  curso: 'Sorteo en curso',
  realizado: 'Sorteo realizado',
  finalizado: 'Finalizado',
  alerta: 'Requiere reinicio',
};
