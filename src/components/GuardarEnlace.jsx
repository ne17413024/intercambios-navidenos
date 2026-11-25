import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { BotonCopiar, BotonWhatsApp } from './BotonesCompartir.jsx';
import { enlacePrivado } from '../utils/formato.js';
import { recordarToken, olvidarToken, tokenRecordado } from '../services/participacion.js';

/** Bloque para que el participante guarde SU enlace privado. */
export default function GuardarEnlace({ id, token, nombreIntercambio, compacto = false }) {
  const enlace = enlacePrivado(id, token);
  const [recordar, setRecordar] = useState(() => tokenRecordado(id) === token);

  const alternar = (e) => {
    const v = e.target.checked;
    setRecordar(v);
    if (v) recordarToken(id, token);
    else olvidarToken(id);
  };

  return (
    <div className={`guardar-enlace ${compacto ? 'compacto' : ''}`}>
      <div className="fila" style={{ gap: '0.5rem' }}>
        <KeyRound size={18} className="icono-dorado" />
        <strong>Tu enlace privado</strong>
      </div>
      {!compacto && (
        <p className="texto-suave">
          Es tu llave secreta: con él descubrirás a quién le regalas. Nadie más lo tiene, ni siquiera el organizador. No lo
          compartas con nadie.
        </p>
      )}
      <code className="enlace-mostrado">{enlace}</code>
      <div className="fila">
        <BotonCopiar texto={enlace} chico />
        <BotonWhatsApp
          mensaje={`🔑 Mi enlace privado para "${nombreIntercambio}" (no compartir): ${enlace}`}
          etiqueta="Enviármelo"
          chico
        />
      </div>
      <label className="casilla">
        <input type="checkbox" checked={recordar} onChange={alternar} />
        <span>
          Recordar en este dispositivo <span className="texto-suave">(se guarda solo en este navegador)</span>
        </span>
      </label>
    </div>
  );
}
