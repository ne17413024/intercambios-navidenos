import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, CalendarDays, Wallet, Pencil, Trash2, Users, Link2, BadgeCheck, Clock, ShieldCheck,
  Shuffle, RotateCcw, Play, ShieldAlert, Unlink, Lock, Gift, Info, Heart, Lightbulb,
} from 'lucide-react';
import { useTiempoReal } from '../hooks/useTiempoReal.js';
import { useAuth, useToast } from '../hooks/useAuth.js';
import CargandoPagina from '../components/Cargando.jsx';
import EstadoInsignia from '../components/EstadoInsignia.jsx';
import ConfirmarDialogo from '../components/Modal.jsx';
import { BotonCopiar, BotonWhatsApp } from '../components/BotonesCompartir.jsx';
import { eliminarIntercambio, iniciarSorteo, reiniciarSorteo, liberarRegistro } from '../services/intercambios.js';
import { etapaCeremonia } from '../services/participacion.js';
import { estadoVisible } from '../utils/estado.js';
import {
  formatearFecha, textoPresupuesto, enlaceGeneral, enlaceInvitacion, diasRestantes,
} from '../utils/formato.js';
import { mensajeError } from '../utils/errores.js';
import { aListaEnlaces } from '../utils/enlaces.js';
import { ListaEnlaces } from '../components/Enlaces.jsx';

function BarraPaso({ etiqueta, valor, total, activo }) {
  const pct = total ? Math.round((valor / total) * 100) : 0;
  return (
    <div className={`paso-progreso ${activo ? 'activo' : ''} ${valor === total ? 'hecho' : ''}`}>
      <div className="fila-entre">
        <span>{etiqueta}</span>
        <span className="paso-progreso-cuenta">
          {valor}/{total}
        </span>
      </div>
      <div className="barra-progreso">
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function DetalleIntercambio() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { usuario } = useAuth();
  const intercambio = useTiempoReal(`intercambios/${id}`);
  const participantes = useTiempoReal(`participantes/${id}`);
  const registro = useTiempoReal(`registro/${id}`);
  const enCadena = useTiempoReal(`cadena/${id}/de`);
  const marcas = useTiempoReal(`sorteo/${id}/marcas`);
  const alertas = useTiempoReal(`sorteo/${id}/alertas`);
  const deseos = useTiempoReal(`deseos/${id}`);
  const [dialogo, setDialogo] = useState(null); // 'eliminar' | 'iniciar' | 'reiniciar' | { liberar }

  const datos = intercambio.datos;
  const estado = useMemo(
    () =>
      etapaCeremonia(
        {
          intercambio: datos,
          participantes: participantes.datos,
          registro: registro.datos,
          enCadena: enCadena.datos,
          marcas: marcas.datos,
          alertas: alertas.datos,
        },
        null,
      ),
    [datos, participantes.datos, registro.datos, enCadena.datos, marcas.datos, alertas.datos],
  );

  const cargando = [intercambio, participantes, registro, enCadena, marcas, alertas].some((x) => x.cargando);
  if (cargando) return <CargandoPagina texto="Cargando intercambio…" />;
  if (!datos || datos.owner !== usuario.uid) return <Navigate to="/panel" replace />;

  const { orden, n, registrados, barajados, etapa, pendientes } = estado;
  const visible = estadoVisible(datos, n, marcas.datos, alertas.datos);
  const enPreparacion = datos.estado === 'preparacion';
  const todosRegistrados = n >= 2 && registrados === n;
  // Quien se registra baraja en ese momento; si cerró la página antes de
  // terminar, lo completa al volver a abrir su enlace.
  const todosListos = todosRegistrados && barajados === n;
  const presupuesto = textoPresupuesto(datos.presupuestoMin, datos.presupuestoMax);
  const general = enlaceGeneral(id);

  const mensajeInvitacion = (p) =>
    `🎄 ¡Hola ${p.nombre}! Te invito al intercambio "${datos.nombre}" (${formatearFecha(datos.fecha)}). ` +
    `Abre este enlace para generar tu enlace privado y, cuando sea el sorteo, descubrir a quién le regalas: ${enlaceInvitacion(id, p.pid)}`;
  const mensajeGeneral =
    `🎄 ¡Estás invitado al intercambio "${datos.nombre}" (${formatearFecha(datos.fecha)})! ` +
    `Entra, elige tu nombre y genera tu enlace privado: ${general}`;
  const mensajeRecordatorio = (p) =>
    `🎁 ${p.nombre}, ¡ya empezó el sorteo de "${datos.nombre}"! Abre tu enlace privado (el que guardaste al registrarte) cuando puedas: tu teléfono hace su parte en segundos y no tienes que coincidir con nadie.`;
  const mensajeRebarajar = (p) =>
    `🎄 ${p.nombre}, abre otra vez tu enlace privado del intercambio "${datos.nombre}" (el que guardaste al registrarte) para preparar tu lugar en el sorteo. Solo tarda unos segundos.`;

  const accion = async (fn, exito) => {
    try {
      await fn();
      if (exito) toast.exito(exito);
      setDialogo(null);
    } catch (e) {
      toast.error(mensajeError(e));
    }
  };

  return (
    <div className="contenedor pagina">
      <Link to="/panel" className="volver">
        <ArrowLeft size={18} /> Mis intercambios
      </Link>

      <header className="detalle-cabecera aparecer">
        <div className="pila" style={{ gap: '0.6rem' }}>
          <EstadoInsignia estado={visible} />
          <h1>{datos.nombre}</h1>
          <ul className="datos-intercambio en-linea">
            <li>
              <CalendarDays /> {formatearFecha(datos.fecha, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              {diasRestantes(datos.fecha) > 0 && <span className="texto-suave"> · faltan {diasRestantes(datos.fecha)} días</span>}
            </li>
            {presupuesto && (
              <li>
                <Wallet /> {presupuesto}
              </li>
            )}
            <li>
              <Users /> {n} participantes
            </li>
          </ul>
          {datos.descripcion && <p className="detalle-descripcion">{datos.descripcion}</p>}
          {aListaEnlaces(datos.ideas).length > 0 && (
            <details className="detalles-ideas">
              <summary>
                <Lightbulb size={16} /> Ideas de regalo ({aListaEnlaces(datos.ideas).length})
              </summary>
              <ListaEnlaces enlaces={aListaEnlaces(datos.ideas)} />
            </details>
          )}
        </div>
        <div className="fila">
          <button type="button" className="btn btn-secundario" onClick={() => navigate(`/intercambios/${id}/editar`)}>
            <Pencil /> Editar
          </button>
          <button type="button" className="btn btn-peligro" onClick={() => setDialogo('eliminar')}>
            <Trash2 /> Eliminar
          </button>
        </div>
      </header>

      <div className="detalle-rejilla">
        <div className="pila">
          {/* ---------- Sorteo ---------- */}
          <section className="tarjeta pila panel-sorteo">
            <h2 className="titulo-seccion">
              <Shuffle /> Sorteo secreto
            </h2>

            {etapa === 'alerta' && (
              <div className="aviso aviso-error">
                <ShieldAlert />
                <div>
                  <p>
                    <strong>Se detectó una inconsistencia en el sorteo.</strong> Por seguridad nadie verá un resultado.
                    Reinicia el sorteo para volver a empezar.
                  </p>
                  <ul className="lista-alertas">
                    {Object.entries(alertas.datos || {}).map(([pid, texto]) => (
                      <li key={pid}>
                        {participantes.datos?.[pid]?.nombre || 'Participante'}: {texto}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {etapa === 'inscripcion' && (
              <>
                <p className="texto-suave">
                  Cada participante debe abrir su invitación y generar su enlace privado desde su propio teléfono.
                  Cuando todos estén registrados podrás iniciar el sorteo.
                </p>
                <BarraPaso etiqueta="Participantes registrados" valor={registrados} total={n} activo />
                <button
                  type="button"
                  className="btn btn-rojo btn-grande"
                  disabled={!todosListos}
                  onClick={() => setDialogo('iniciar')}
                >
                  <Play /> Iniciar sorteo
                </button>
                {!todosRegistrados && (
                  <p className="ayuda-chica">
                    <Clock size={14} /> Faltan {n - registrados} persona{n - registrados === 1 ? '' : 's'} por registrarse.
                  </p>
                )}
                {todosRegistrados && !todosListos && (
                  <div className="tarjeta-suave">
                    <p className="etiqueta" style={{ marginBottom: '0.5rem' }}>
                      Falta que abran su enlace privado una vez más:
                    </p>
                    <ul className="lista-esperando">
                      {pendientes.map((p) => (
                        <li key={p.pid}>
                          <span>{p.nombre}</span>
                          <BotonWhatsApp mensaje={mensajeRebarajar(p)} etiqueta="Recordar" chico />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}

            {['cadena', 'partes', 'sellado'].includes(etapa) && (
              <>
                <p className="texto-suave">
                  El sorteo se está realizando entre los teléfonos de los participantes. Cada persona solo tiene que
                  abrir su enlace privado cuando pueda (dos veces en total), en cualquier orden y sin coincidir con
                  nadie.
                </p>
                {etapa === 'cadena' && (
                  <BarraPaso etiqueta="Mezcla pendiente" valor={barajados} total={n} activo />
                )}
                <BarraPaso etiqueta="1. Descifrado conjunto" valor={estado.partes} total={n} activo={etapa === 'partes'} />
                <BarraPaso etiqueta="2. Sellado de resultados" valor={estado.sellos} total={n} activo={etapa === 'sellado'} />
                {pendientes.length > 0 && (
                  <div className="tarjeta-suave">
                    <p className="etiqueta" style={{ marginBottom: '0.5rem' }}>
                      Esperando a:
                    </p>
                    <ul className="lista-esperando">
                      {pendientes.map((p) => (
                        <li key={p.pid}>
                          <span>{p.nombre}</span>
                          <BotonWhatsApp mensaje={mensajeRecordatorio(p)} etiqueta="Recordar" chico />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}

            {etapa === 'listo' && (
              <div className="sorteo-listo">
                <Gift />
                <div>
                  <h3>¡Sorteo realizado!</h3>
                  <p className="texto-suave">
                    Cada participante ya puede descubrir a quién le regala desde su enlace privado. Tú tampoco puedes
                    verlo: los resultados solo se descifran en el teléfono de cada persona.
                  </p>
                </div>
              </div>
            )}

            {!enPreparacion && (
              <button type="button" className="btn btn-peligro" onClick={() => setDialogo('reiniciar')}>
                <RotateCcw /> Reiniciar sorteo
              </button>
            )}
          </section>

          {/* ---------- Participantes ---------- */}
          <section className="tarjeta pila">
            <div className="fila-entre">
              <h2 className="titulo-seccion">
                <Users /> Participantes
              </h2>
              {!enPreparacion && (
                <span className="insignia insignia-finalizado">
                  <Lock /> Lista bloqueada
                </span>
              )}
            </div>
            <ul className="tabla-participantes">
              {orden.map((p) => {
                const reg = registro.datos?.[p.pid];
                const susDeseos = aListaEnlaces(deseos.datos?.[p.pid]);
                return (
                  <li key={p.pid}>
                    <span className="avatar">{p.nombre.charAt(0).toUpperCase()}</span>
                    <div className="tabla-participantes-nombre">
                      <strong>{p.nombre}</strong>
                      {reg ? (
                        <span className="estado-enlace ok">
                          <BadgeCheck size={15} /> Enlace generado
                        </span>
                      ) : (
                        <span className="estado-enlace pendiente">
                          <Clock size={15} /> Pendiente de registrarse
                        </span>
                      )}
                      {susDeseos.length > 0 && (
                        <details className="deseos-participante">
                          <summary>
                            <Heart size={14} /> Lista de deseos ({susDeseos.length})
                          </summary>
                          <ListaEnlaces enlaces={susDeseos} />
                        </details>
                      )}
                    </div>
                    <div className="fila acciones-participante">
                      {enPreparacion && !reg && (
                        <>
                          <BotonCopiar texto={enlaceInvitacion(id, p.pid)} etiqueta="Copiar invitación" chico soloIcono />
                          <BotonWhatsApp mensaje={mensajeInvitacion(p)} chico />
                          <button
                            type="button"
                            className="btn btn-fantasma btn-icono"
                            onClick={() => setDialogo({ liberar: p })}
                            aria-label={`Liberar el registro de ${p.nombre}`}
                            title="Si no logra registrarse, libera su lugar para que lo intente de nuevo"
                          >
                            <Unlink />
                          </button>
                        </>
                      )}
                      {enPreparacion && reg && (
                        <button
                          type="button"
                          className="btn btn-fantasma btn-chico"
                          onClick={() => setDialogo({ liberar: p })}
                          title="Invalidar su enlace para que vuelva a registrarse"
                        >
                          <Unlink /> Liberar
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <aside className="pila">
          <section className="tarjeta pila">
            <h2 className="titulo-seccion">
              <Link2 /> Enlace general
            </h2>
            <p className="texto-suave">Compártelo en el grupo: cada persona elige su nombre y genera su enlace privado.</p>
            <code className="enlace-mostrado">{general}</code>
            <div className="fila">
              <BotonCopiar texto={general} chico />
              <BotonWhatsApp mensaje={mensajeGeneral} etiqueta="Compartir" chico />
            </div>
          </section>

          <section className="tarjeta-suave pila privacidad-nota">
            <h3 className="titulo-seccion">
              <ShieldCheck /> Tu privacidad como organizador
            </h3>
            <p>
              Las invitaciones <strong>no</strong> contienen secretos. El enlace privado de cada persona se crea en su
              propio teléfono y nunca pasa por ti.
            </p>
            <p>
              No existe ninguna pantalla con las parejas: ni siquiera con acceso a la base de datos se pueden deducir,
              porque todo se guarda cifrado con llaves que solo tienen los participantes.
            </p>
            <p className="ayuda-chica">
              <Info size={14} /> Si alguien te dice que su nombre “ya estaba registrado” sin haberlo hecho, usa
              “Liberar” y pídele que se registre de nuevo.
            </p>
          </section>
        </aside>
      </div>

      <ConfirmarDialogo
        abierto={dialogo === 'eliminar'}
        titulo="¿Eliminar este intercambio?"
        textoBoton="Eliminar definitivamente"
        onConfirmar={() =>
          accion(async () => {
            await eliminarIntercambio(id);
            navigate('/panel', { replace: true });
          }, 'Intercambio eliminado')
        }
        onCancelar={() => setDialogo(null)}
      >
        Se borrarán los participantes, los enlaces privados y el sorteo. Esta acción no se puede deshacer.
      </ConfirmarDialogo>

      <ConfirmarDialogo
        abierto={dialogo === 'iniciar'}
        titulo="¿Iniciar el sorteo?"
        tono="oro"
        textoBoton="Iniciar sorteo"
        onConfirmar={() => accion(() => iniciarSorteo(id), 'Sorteo iniciado. ¡Avisa a los participantes!')}
        onCancelar={() => setDialogo(null)}
      >
        La lista de participantes quedará bloqueada. Después, cada persona deberá abrir su enlace privado dos veces
        para que su teléfono complete su parte del sorteo cifrado. No hace falta que coincidan: cada quien entra cuando
        pueda, en cualquier orden.
      </ConfirmarDialogo>

      <ConfirmarDialogo
        abierto={dialogo === 'reiniciar'}
        titulo="¿Reiniciar el sorteo?"
        textoBoton="Reiniciar sorteo"
        textoConfirmacion="REINICIAR"
        onConfirmar={() => accion(() => reiniciarSorteo(id, datos.epoca), 'Sorteo reiniciado. Todos deben registrarse de nuevo.')}
        onCancelar={() => setDialogo(null)}
      >
        Se borrarán todos los resultados cifrados y <strong>todos los enlaces privados dejarán de funcionar</strong>. Cada
        participante tendrá que registrarse otra vez y se hará un sorteo completamente nuevo.
      </ConfirmarDialogo>

      <ConfirmarDialogo
        abierto={Boolean(dialogo?.liberar)}
        titulo={`¿Liberar a ${dialogo?.liberar?.nombre}?`}
        textoBoton="Liberar registro"
        onConfirmar={() => accion(() => liberarRegistro(id, dialogo.liberar.pid), 'Registro liberado')}
        onCancelar={() => setDialogo(null)}
      >
        Su enlace privado actual dejará de funcionar y deberá registrarse de nuevo con su invitación.
        {dialogo?.liberar && enCadena.datos?.[dialogo.liberar.pid] !== undefined && (
          <> Como ya había hecho su parte de la mezcla, los demás tendrán que abrir su enlace una vez más antes de iniciar.</>
        )}
      </ConfirmarDialogo>
    </div>
  );
}
