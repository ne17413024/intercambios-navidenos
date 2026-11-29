import { useState } from 'react';
import { CalendarDays, Wallet, Sparkles, AlertTriangle, Lightbulb } from 'lucide-react';
import Campo from './Campo.jsx';
import EditorParticipantes from './EditorParticipantes.jsx';
import { EditorEnlaces } from './Enlaces.jsx';
import { Spinner } from './Cargando.jsx';
import { validarIntercambio, aDatos } from '../utils/validacion.js';
import { hoyISO } from '../utils/formato.js';

export const formularioVacio = () => ({
  nombre: '',
  descripcion: '',
  fecha: '',
  presupuestoMin: '',
  presupuestoMax: '',
  participantes: [],
  ideas: [],
});

export default function FormularioIntercambio({
  inicial,
  textoEnviar,
  onEnviar,
  bloquearParticipantes = false,
  registrados,
  enviando,
}) {
  const [f, setF] = useState(inicial);
  const [errores, setErrores] = useState({});
  const [intentado, setIntentado] = useState(false);

  const cambiar = (campo) => (e) => {
    const v = e.target.value;
    setF((prev) => {
      const sig = { ...prev, [campo]: v };
      if (intentado) setErrores(validarIntercambio(sig));
      return sig;
    });
  };

  const cambiarParticipantes = (lista) =>
    setF((prev) => {
      const sig = { ...prev, participantes: lista };
      if (intentado) setErrores(validarIntercambio(sig));
      return sig;
    });

  const cambiarIdeas = (ideas) => setF((prev) => ({ ...prev, ideas }));

  const enviar = (e) => {
    e.preventDefault();
    setIntentado(true);
    const errs = validarIntercambio(f);
    setErrores(errs);
    if (Object.keys(errs).length) return;
    onEnviar(aDatos(f));
  };

  return (
    <form className="formulario-intercambio" onSubmit={enviar} noValidate>
      <section className="tarjeta pila">
        <h2 className="titulo-seccion">
          <Sparkles /> Detalles del evento
        </h2>
        <Campo
          etiqueta="Nombre del intercambio"
          placeholder="Ej. Intercambio de termos 2026"
          value={f.nombre}
          onChange={cambiar('nombre')}
          error={errores.nombre}
          maxLength={80}
        />
        <Campo
          etiqueta="Descripción (opcional)"
          placeholder="Ej. Será un intercambio de termos con chocolates. Puede ser un termo Stanley o uno de Starbucks."
          ayuda="Explica qué tipo de regalo darán. Los participantes lo verán al descubrir a quién le regalan."
          value={f.descripcion}
          onChange={cambiar('descripcion')}
          error={errores.descripcion}
          multilinea
          maxLength={500}
        />
        <Campo
          etiqueta="Fecha del evento"
          tipo="date"
          icono={CalendarDays}
          value={f.fecha}
          min={inicial.fecha ? undefined : hoyISO()}
          onChange={cambiar('fecha')}
          error={errores.fecha}
        />
        <div className="rejilla-2">
          <Campo
            etiqueta="Presupuesto mínimo (opcional)"
            tipo="number"
            inputMode="numeric"
            min="0"
            icono={Wallet}
            placeholder="Ej. 300"
            ayuda="Déjalo vacío si no quieren poner mínimo."
            value={f.presupuestoMin}
            onChange={cambiar('presupuestoMin')}
            error={errores.presupuestoMin}
          />
          <Campo
            etiqueta="Presupuesto máximo (opcional)"
            tipo="number"
            inputMode="numeric"
            min="0"
            icono={Wallet}
            placeholder="Ej. 500"
            ayuda="Déjalo vacío si no quieren poner máximo."
            value={f.presupuestoMax}
            onChange={cambiar('presupuestoMax')}
            error={errores.presupuestoMax}
          />
        </div>
      </section>

      <section className="tarjeta pila">
        <div>
          <h2 className="titulo-seccion">
            <Lightbulb /> Ideas de regalo (opcional)
          </h2>
          <p className="texto-suave">
            Pega enlaces de productos que sirvan de ejemplo. Todos los participantes los verán; además, cada quien puede
            armar su propia lista de deseos desde su enlace privado.
          </p>
        </div>
        <EditorEnlaces lista={f.ideas} onChange={cambiarIdeas} placeholderNota="Ej. Termo de 500 ml" />
      </section>

      <section className="tarjeta pila">
        <EditorParticipantes
          participantes={f.participantes}
          onChange={cambiarParticipantes}
          bloqueado={bloquearParticipantes}
          registrados={registrados}
          error={errores.participantes}
        />
        {f.participantes.length === 2 && (
          <div className="aviso aviso-oro">
            <AlertTriangle />
            <p>
              Con solo 2 participantes el resultado es obvio para todos (cada uno le regala al otro). Para que el
              sorteo sea realmente secreto se recomiendan 3 o más.
            </p>
          </div>
        )}
      </section>

      <div className="acciones-formulario">
        <button type="submit" className="btn btn-rojo btn-grande" disabled={enviando}>
          {enviando && <Spinner />}
          {textoEnviar}
        </button>
      </div>
    </form>
  );
}
