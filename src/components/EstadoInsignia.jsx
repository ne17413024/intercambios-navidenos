import { Hourglass, Shuffle, Gift, CheckCheck, ShieldAlert } from 'lucide-react';
import { ETIQUETAS_ESTADO } from '../utils/estado.js';

const ICONOS = {
  preparacion: Hourglass,
  curso: Shuffle,
  realizado: Gift,
  finalizado: CheckCheck,
  alerta: ShieldAlert,
};

export default function EstadoInsignia({ estado }) {
  const Icono = ICONOS[estado] || Hourglass;
  return (
    <span className={`insignia insignia-${estado}`}>
      <Icono aria-hidden />
      {ETIQUETAS_ESTADO[estado]}
    </span>
  );
}
