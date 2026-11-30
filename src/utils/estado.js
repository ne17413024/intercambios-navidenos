import { diasRestantes } from './formato.js';

/** Estado visible de un intercambio, calculado SOLO con datos públicos. */
export function estadoVisible(intercambio) {
  if (!intercambio || intercambio.estado === 'preparacion') return 'preparacion';
  const dias = diasRestantes(intercambio.fecha);
  return dias !== null && dias < 0 ? 'finalizado' : 'realizado';
}

export const ETIQUETAS_ESTADO = {
  preparacion: 'En preparación',
  realizado: 'Sorteo realizado',
  finalizado: 'Finalizado',
};
