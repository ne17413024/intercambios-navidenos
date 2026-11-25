import { useState } from 'react';
import { Plus, Trash2, Pencil, Check, X, UserRound, Lock, BadgeCheck } from 'lucide-react';
import { errorNombreParticipante, MAX_NOMBRE_PARTICIPANTE } from '../utils/validacion.js';
import { normalizarNombre } from '../utils/formato.js';
import { MAX_PARTICIPANTES } from '../utils/derangement.js';

let contadorLocal = 0;
export const nuevaClaveLocal = () => `local-${++contadorLocal}`;

/**
 * participantes: [{ clave, pid?, nombre }]
 * registrados: Set de pid que ya generaron su enlace privado.
 */
export default function EditorParticipantes({ participantes, onChange, bloqueado = false, registrados, error }) {
  const [nuevo, setNuevo] = useState('');
  const [errorNuevo, setErrorNuevo] = useState(null);
  const [editando, setEditando] = useState(null);
  const [textoEdicion, setTextoEdicion] = useState('');
  const [errorEdicion, setErrorEdicion] = useState(null);

  const agregar = () => {
    const err = errorNombreParticipante(nuevo, participantes);
    if (err) return setErrorNuevo(err);
    if (participantes.length >= MAX_PARTICIPANTES) return setErrorNuevo(`Máximo ${MAX_PARTICIPANTES} participantes.`);
    onChange([...participantes, { clave: nuevaClaveLocal(), nombre: normalizarNombre(nuevo) }]);
    setNuevo('');
    setErrorNuevo(null);
  };

  const empezarEdicion = (p) => {
    setEditando(p.clave);
    setTextoEdicion(p.nombre);
    setErrorEdicion(null);
  };

  const guardarEdicion = (indice) => {
    const err = errorNombreParticipante(textoEdicion, participantes, indice);
    if (err) return setErrorEdicion(err);
    onChange(participantes.map((p, i) => (i === indice ? { ...p, nombre: normalizarNombre(textoEdicion) } : p)));
    setEditando(null);
  };

  const eliminar = (indice) => onChange(participantes.filter((_, i) => i !== indice));

  return (
    <div className="editor-participantes">
      <div className="fila-entre">
        <span className="etiqueta">Participantes</span>
        <span className="contador-participantes">
          {participantes.length} / {MAX_PARTICIPANTES}
        </span>
      </div>

      {bloqueado ? (
        <div className="aviso aviso-oro">
          <Lock />
          <p>El sorteo ya comenzó: la lista de participantes está bloqueada para proteger el resultado.</p>
        </div>
      ) : (
        <div className="agregar-participante">
          <div className="campo" style={{ flex: 1 }}>
            <label htmlFor="nuevo-participante" className="sr-only">
              Nombre del participante
            </label>
            <div className="entrada-con-icono">
              <UserRound aria-hidden />
              <input
                id="nuevo-participante"
                className="entrada"
                placeholder="Nombre del participante"
                value={nuevo}
                maxLength={MAX_NOMBRE_PARTICIPANTE}
                aria-invalid={errorNuevo ? 'true' : undefined}
                onChange={(e) => {
                  setNuevo(e.target.value);
                  setErrorNuevo(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    agregar();
                  }
                }}
              />
            </div>
            {errorNuevo && <span className="error-campo">{errorNuevo}</span>}
          </div>
          <button type="button" className="btn btn-primario" onClick={agregar}>
            <Plus /> Agregar
          </button>
        </div>
      )}

      {participantes.length === 0 ? (
        <p className="lista-vacia texto-suave">Aún no hay participantes. Agrega al menos dos.</p>
      ) : (
        <ul className="lista-participantes">
          {participantes.map((p, i) => {
            const registrado = p.pid && registrados?.has(p.pid);
            return (
              <li key={p.clave} className="participante-item aparecer">
                <span className="avatar">{p.nombre.charAt(0).toUpperCase()}</span>
                {editando === p.clave ? (
                  <div className="edicion-inline">
                    <input
                      className="entrada"
                      value={textoEdicion}
                      maxLength={MAX_NOMBRE_PARTICIPANTE}
                      autoFocus
                      aria-label="Editar nombre"
                      aria-invalid={errorEdicion ? 'true' : undefined}
                      onChange={(e) => {
                        setTextoEdicion(e.target.value);
                        setErrorEdicion(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          guardarEdicion(i);
                        }
                        if (e.key === 'Escape') setEditando(null);
                      }}
                    />
                    {errorEdicion && <span className="error-campo">{errorEdicion}</span>}
                  </div>
                ) : (
                  <span className="participante-nombre">
                    {p.nombre}
                    {registrado && (
                      <span className="mini-registrado" title="Ya generó su enlace privado">
                        <BadgeCheck size={15} /> registrado
                      </span>
                    )}
                  </span>
                )}
                {!bloqueado && (
                  <div className="participante-acciones">
                    {editando === p.clave ? (
                      <>
                        <button type="button" className="btn btn-fantasma btn-icono" onClick={() => guardarEdicion(i)} aria-label="Guardar nombre">
                          <Check />
                        </button>
                        <button type="button" className="btn btn-fantasma btn-icono" onClick={() => setEditando(null)} aria-label="Cancelar edición">
                          <X />
                        </button>
                      </>
                    ) : (
                      <>
                        <button type="button" className="btn btn-fantasma btn-icono" onClick={() => empezarEdicion(p)} aria-label={`Editar a ${p.nombre}`}>
                          <Pencil />
                        </button>
                        <button type="button" className="btn btn-fantasma btn-icono quitar" onClick={() => eliminar(i)} aria-label={`Eliminar a ${p.nombre}`}>
                          <Trash2 />
                        </button>
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {error && <span className="error-campo">{error}</span>}
    </div>
  );
}
