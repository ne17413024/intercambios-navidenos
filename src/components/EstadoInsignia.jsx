import { Hourglass, Gift, CheckCheck } from 'lucide-react';
import { ETIQUETAS_ESTADO } from '../utils/estado.js';

const ICONOS = {
  preparacion: Hourglass,
  realizado: Gift,
  finalizado: CheckCheck,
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
