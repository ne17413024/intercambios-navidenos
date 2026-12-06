import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CalendarDays, Wallet, UserRound, BadgeCheck, KeyRound, ArrowRight, Lock, PartyPopper, ShieldCheck, Lightbulb } from 'lucide-react';
import LayoutParticipante from '../layouts/LayoutParticipante.jsx';
import CargandoPagina, { Spinner } from '../components/Cargando.jsx';
import GuardarEnlace from '../components/GuardarEnlace.jsx';
import { useTiempoReal } from '../hooks/useTiempoReal.js';
import { useToast } from '../hooks/useAuth.js';
import { asegurarSesion } from '../services/auth.js';
import { registrarParticipante, tokenRecordado, recordarToken } from '../services/participacion.js';
import { ordenarParticipantes } from '../services/protocolo.js';
import { formatearFecha, textoPresupuesto } from '../utils/formato.js';
import { mensajeError } from '../utils/errores.js';
import { aListaEnlaces } from '../utils/enlaces.js';
import { ListaEnlaces } from '../components/Enlaces.jsx';

function TarjetaMensaje({ icono: Icono, titulo, children }) {
  return (
    <div className="tarjeta-participante aparecer">
      <div className="icono-circular">
        <Icono />
      </div>
      <h1>{titulo}</h1>
      {children}
    </div>
  );
}

export default function Participar() {
  const { id, pid: pidInvitacion } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [sesion, setSesion] = useState(false);
  const [errorSesion, setErrorSesion] = useState(null);
  const [elegido, setElegido] = useState(pidInvitacion || null);
  const [registrando, setRegistrando] = useState(false);
  const [token, setToken] = useState(null);

  useEffect(() => {
    asegurarSesion()
      .then(() => setSesion(true))
      .catch((e) => setErrorSesion(mensajeError(e, 'No se pudo conectar.')));
  }, []);

  const intercambio = useTiempoReal(sesion ? `intercambios/${id}` : null);
  const participantes = useTiempoReal(sesion ? `participantes/${id}` : null);
  const registro = useTiempoReal(sesion ? `registro/${id}` : null);
  const recordado = tokenRecordado(id);

  if (errorSesion) {
    return (
      <LayoutParticipante>
        <TarjetaMensaje icono={Lock} titulo="No pudimos conectarnos">
          <p className="texto-suave">{errorSesion}</p>
        </TarjetaMensaje>
      </LayoutParticipante>
    );
  }

  if (!sesion || intercambio.cargando || participantes.cargando || registro.cargando) {
    return (
      <LayoutParticipante>
        <CargandoPagina texto="Preparando tu invitación…" />
      </LayoutParticipante>
    );
  }

  const datos = intercambio.datos;
  if (!datos) {
    return (
      <LayoutParticipante>
        <TarjetaMensaje icono={Lock} titulo="Intercambio no encontrado">
          <p className="texto-suave">El enlace no es válido o el intercambio fue eliminado.</p>
          <Link to="/" className="btn btn-primario">
            Ir al inicio
          </Link>
        </TarjetaMensaje>
      </LayoutParticipante>
    );
  }

  const orden = ordenarParticipantes(participantes.datos);
  const presupuesto = textoPresupuesto(datos.presupuestoMin, datos.presupuestoMax);
  const persona = orden.find((p) => p.pid === elegido);

  const registrar = async () => {
    setRegistrando(true);
    try {
      const t = await registrarParticipante(id, elegido);
      recordarToken(id, t);
      setToken(t);
      toast.exito('¡Listo! Tu enlace privado fue creado en este dispositivo.');
    } catch (e) {
      toast.error(mensajeError(e, 'No se pudo completar el registro.'));
    } finally {
      setRegistrando(false);
    }
  };

  const encabezado = (
    <div className="participante-encabezado">
      <span className="etiqueta-dorada">Intercambio navideño</span>
      <h1>{datos.nombre}</h1>
      <ul className="datos-intercambio en-linea centro">
        <li>
          <CalendarDays /> {formatearFecha(datos.fecha)}
        </li>
        {presupuesto && (
          <li>
            <Wallet /> {presupuesto}
          </li>
        )}
      </ul>
      {datos.descripcion && <p className="texto-suave">{datos.descripcion}</p>}
      {aListaEnlaces(datos.ideas).length > 0 && (
        <details className="detalles-ideas">
          <summary>
            <Lightbulb size={16} /> Ideas de regalo del organizador
          </summary>
          <ListaEnlaces enlaces={aListaEnlaces(datos.ideas)} />
        </details>
      )}
    </div>
  );

  // Registro completado
  if (token) {
    return (
      <LayoutParticipante>
        <div className="tarjeta-participante aparecer">
          <div className="icono-circular oro">
            <PartyPopper />
          </div>
          <h1>¡Ya estás dentro, {persona?.nombre}!</h1>
          <p className="texto-suave">
            Guarda tu enlace privado. En cuanto el organizador inicie el sorteo, ábrelo y verás a quién le regalas, sin
            esperar a nadie. Ahí también puedes armar tu lista de deseos (opcional).
          </p>
          <GuardarEnlace id={id} token={token} nombreIntercambio={datos.nombre} />
          <button type="button" className="btn btn-rojo btn-grande btn-bloque" onClick={() => navigate(`/intercambio/${id}/resultado#${token}`)}>
            Ir a mi enlace privado <ArrowRight />
          </button>
        </div>
      </LayoutParticipante>
    );
  }

  return (
    <LayoutParticipante>
      <div className="tarjeta-participante ancha aparecer">
        {encabezado}

        {recordado && (
          <div className="aviso aviso-oro">
            <KeyRound />
            <div className="fila-entre" style={{ width: '100%' }}>
              <span>Ya tienes un enlace privado guardado en este dispositivo.</span>
              <button type="button" className="btn btn-primario btn-chico" onClick={() => navigate(`/intercambio/${id}/resultado#${recordado}`)}>
                Abrir mi enlace
              </button>
            </div>
          </div>
        )}

        {datos.estado !== 'preparacion' && recordado ? null : datos.estado !== 'preparacion' ? (
          <div className="aviso aviso-info">
            <Lock />
            <div className="pila" style={{ gap: '0.5rem' }}>
              <p>
                La inscripción ya está cerrada y el sorteo está en marcha. Si ya te registraste, abre el enlace privado
                que guardaste para ver tu resultado.
              </p>
              <p>
                <strong>¿Perdiste tu enlace?</strong> No lo encontramos en este navegador. Abre esta misma invitación en
                el celular y la app donde te registraste (por ejemplo, desde WhatsApp si ahí la abriste) y aparecerá el
                botón “Abrir mi enlace”. Si ya no lo tienes en ningún lado, pide al organizador que reinicie el sorteo.
              </p>
            </div>
          </div>
        ) : (
          <>
            <h2 className="pregunta">¿Quién eres?</h2>
            <p className="texto-suave centro">
              Elige tu nombre para crear tu enlace privado. Se genera aquí, en tu dispositivo, y nadie más lo verá.
            </p>
            <ul className="selector-nombres" role="radiogroup" aria-label="Participantes">
              {orden.map((p) => {
                const ocupado = Boolean(registro.datos?.[p.pid]);
                return (
                  <li key={p.pid}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={elegido === p.pid}
                      className={`opcion-nombre ${elegido === p.pid ? 'activa' : ''}`}
                      disabled={ocupado}
                      onClick={() => setElegido(p.pid)}
                    >
                      <span className="avatar">{p.nombre.charAt(0).toUpperCase()}</span>
                      <span className="opcion-nombre-texto">{p.nombre}</span>
                      {ocupado ? (
                        <span className="mini-registrado">
                          <BadgeCheck size={15} /> registrado
                        </span>
                      ) : (
                        <UserRound size={16} className="texto-suave" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>

            {persona && registro.datos?.[persona.pid] && (
              <div className="aviso aviso-error">
                <Lock />
                <p>
                  <strong>{persona.nombre}</strong> ya generó su enlace privado. Si no fuiste tú, avisa al organizador para
                  que libere tu registro.
                </p>
              </div>
            )}

            {persona && !registro.datos?.[persona.pid] && (
              <div className="confirmar-identidad aparecer">
                <p>
                  Vas a registrarte como <strong>{persona.nombre}</strong>. Hazlo solo si de verdad eres tú.
                </p>
                <button type="button" className="btn btn-rojo btn-grande btn-bloque" onClick={registrar} disabled={registrando}>
                  {registrando ? <Spinner /> : <ShieldCheck />}
                  {registrando ? 'Generando tus llaves secretas…' : `Sí, soy ${persona.nombre}`}
                </button>
                <p className="auth-legal">
                  Al registrarte aceptas los <Link to="/terminos">Términos de uso</Link> y el{' '}
                  <Link to="/privacidad">Aviso de privacidad</Link>.
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </LayoutParticipante>
  );
}
