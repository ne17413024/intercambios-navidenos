import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, CalendarDays, Wallet, Pencil, Trash2, Users, Link2, BadgeCheck, Clock, ShieldCheck,
  Shuffle, RotateCcw, Play, ShieldAlert, Unlink, Lock, Gift, Info, Heart, Lightbulb, AlertTriangle, KeyRound,
  HandHeart, Eye, EyeOff,
} from 'lucide-react';
import { useTiempoReal } from '../hooks/useTiempoReal.js';
import { useAuth, useToast } from '../hooks/useAuth.js';
import CargandoPagina from '../components/Cargando.jsx';
import EstadoInsignia from '../components/EstadoInsignia.jsx';
import ConfirmarDialogo from '../components/Modal.jsx';
import { BotonCopiar, BotonWhatsApp } from '../components/BotonesCompartir.jsx';
import { eliminarIntercambio, iniciarSorteo, reiniciarSorteo, liberarRegistro } from '../services/intercambios.js';
import { ordenarParticipantes, registroVigente } from '../services/protocolo.js';
import { estadoVisible } from '../utils/estado.js';
import {
  formatearFecha, textoPresupuesto, enlaceGeneral, enlaceInvitacion, diasRestantes,
} from '../utils/formato.js';
import { mensajeError } from '../utils/errores.js';
import { aListaEnlaces } from '../utils/enlaces.js';
import { ListaEnlaces } from '../components/Enlaces.jsx';
import { deducirFaltantes, asignacionSegura } from '../utils/recuperacion.js';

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

/**
 * Recuperación por descarte: los que conservan su enlace mandan a quién le
 * regalan y aquí se deduce qué les toca a quienes lo perdieron.
 */
function RecuperarPerdidos({ datos, orden, ayuda }) {
  const [mostrar, setMostrar] = useState(false);
  const nombre = (pid) => orden.find((p) => p.pid === pid)?.nombre ?? '¿?';
  const pids = orden.map((p) => p.pid);
  const { enviaron, faltan, repetidos, opciones, demasiados } = deducirFaltantes(pids, ayuda);
  const seguras = asignacionSegura(faltan, opciones);
  const propuesta = opciones[0];

  const mensajePedir =
    `🙏 ¡Hola! En "${datos.nombre}" alguien perdió su enlace. Para no reiniciar el sorteo: abre tu enlace privado, ` +
    `descubre tu resultado y toca "Ayudar al organizador". Solo el organizador lo verá.`;
  const mensajeResultado = (giver, receptor) =>
    `🎁 ¡Hola ${nombre(giver)}! En "${datos.nombre}" te toca regalarle a: ${nombre(receptor)}. ¡Shhh, es secreto!`;

  return (
    <details className="detalles-enlace recuperar-perdidos">
      <summary>
        <HandHeart size={16} /> Recuperar resultados perdidos
      </summary>
      <div className="pila" style={{ gap: '0.75rem' }}>
        <p className="texto-suave">
          Si alguien perdió su enlace y no lo recupera con “Reenviar”, pide a los demás que abran su enlace y toquen
          “Ayudar al organizador”. Cuando solo falten quienes perdieron su enlace, aquí verás a quién le toca a cada uno.
          Ojo: tú verás a quién le regala cada persona que lo mande.
        </p>
        <BotonWhatsApp mensaje={mensajePedir} etiqueta="Pedir ayuda al grupo" chico />
        <BarraPaso etiqueta="Ya mandaron su resultado" valor={enviaron.length} total={orden.length} activo />
        {faltan.length > 0 && (
          <p className="ayuda-chica">
            <Clock size={14} /> Faltan: {faltan.map(nombre).join(', ')}
          </p>
        )}

        {repetidos.length > 0 && (
          <div className="aviso aviso-error">
            <AlertTriangle />
            <p>
              Más de una persona dijo que le regala a {repetidos.map(nombre).join(', ')}. Alguien se equivocó: pídeles
              que abran su enlace de nuevo y revisen.
            </p>
          </div>
        )}

        {!repetidos.length && faltan.length > 0 && demasiados && (
          <p className="ayuda-chica">
            <Info size={14} /> Todavía faltan muchas personas; espera a que más manden su resultado.
          </p>
        )}

        {!repetidos.length && faltan.length > 0 && !demasiados && !propuesta && (
          <div className="aviso aviso-error">
            <AlertTriangle />
            <p>Con lo que mandaron no hay un reparto posible. Pide a todos que revisen su resultado.</p>
          </div>
        )}

        {!repetidos.length && propuesta && (
          <>
            <p className="ayuda-chica">
              <Info size={14} /> Úsalo solo cuando los que faltan sean justo quienes perdieron su enlace.
            </p>
            <button type="button" className="btn btn-secundario btn-chico" onClick={() => setMostrar((m) => !m)}>
              {mostrar ? <EyeOff /> : <Eye />}
              {mostrar ? 'Ocultar' : 'Ver a quién le toca a quienes faltan'}
            </button>
            {mostrar && (
              <ul className="lista-recuperados">
                {faltan.map((giver) => (
                  <li key={giver} className="fila-entre">
                    <span>
                      <strong>{nombre(giver)}</strong> le regala a <strong>{nombre(propuesta[giver])}</strong>
                      {!seguras[giver] && <span className="texto-suave"> (sugerido)</span>}
                    </span>
                    <BotonWhatsApp mensaje={mensajeResultado(giver, propuesta[giver])} etiqueta="Enviar" chico />
                  </li>
                ))}
              </ul>
            )}
            {mostrar && opciones.length > 1 && (
              <p className="ayuda-chica">
                <Info size={14} /> Hay {opciones.length} formas posibles de repartir los que faltan y cualquiera es
                válida: nadie se toca a sí mismo y quienes ya compraron no cambian nada.
              </p>
            )}
          </>
        )}
      </div>
    </details>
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
  const resultados = useTiempoReal(`sorteo/${id}/resultados`);
  const deseos = useTiempoReal(`deseos/${id}`);
  const ayuda = useTiempoReal(
    intercambio.datos?.owner === usuario.uid && intercambio.datos?.estado === 'sorteo' ? `ayuda/${id}` : null,
  );
  const [dialogo, setDialogo] = useState(null); // 'eliminar' | 'iniciar' | 'reiniciar' | { liberar }

  const datos = intercambio.datos;
  const cargando = [intercambio, participantes, registro, resultados].some((x) => x.cargando);
  if (cargando) return <CargandoPagina texto="Cargando intercambio…" />;
  if (!datos || datos.owner !== usuario.uid) return <Navigate to="/panel" replace />;

  const orden = ordenarParticipantes(participantes.datos);
  const n = orden.length;
  const vigente = (pid) => registroVigente(registro.datos?.[pid]);
  // Registros hechos con la versión anterior de la app: hay que liberarlos.
  const anteriores = orden.filter((p) => registro.datos?.[p.pid] && !vigente(p.pid));
  const registrados = orden.filter((p) => vigente(p.pid)).length;
  const visible = estadoVisible(datos);
  const enPreparacion = datos.estado === 'preparacion';
  const todosRegistrados = n >= 2 && registrados === n;
  // Un sorteo iniciado con la versión anterior no tiene resultados cifrados.
  const sorteoAnterior = !enPreparacion && !resultados.datos;
  const presupuesto = textoPresupuesto(datos.presupuestoMin, datos.presupuestoMax);
  const dias = diasRestantes(datos.fecha);
  const general = enlaceGeneral(id);

  const mensajeInvitacion = (p) =>
    `🎄 ¡Hola ${p.nombre}! Te invito al intercambio "${datos.nombre}" (${formatearFecha(datos.fecha)}). ` +
    `Abre este enlace para generar tu enlace privado y, cuando sea el sorteo, descubrir a quién le regalas: ${enlaceInvitacion(id, p.pid)}`;
  const mensajeGeneral =
    `🎄 ¡Estás invitado al intercambio "${datos.nombre}" (${formatearFecha(datos.fecha)})! ` +
    `Entra, elige tu nombre y genera tu enlace privado: ${general}`;
  const mensajeRecuperar = (p) =>
    `🔑 ¡Hola ${p.nombre}! Si perdiste tu enlace privado de "${datos.nombre}", abre este enlace en el MISMO celular ` +
    `y la MISMA app donde te registraste (si te registraste desde WhatsApp, ábrelo desde WhatsApp) y toca ` +
    `"Abrir mi enlace": ${enlaceInvitacion(id, p.pid)}`;
  const mensajeSorteoListo =
    `🎁 ¡Ya está el sorteo de "${datos.nombre}"! Abre tu enlace privado (el que guardaste al registrarte) para ver a quién le regalas.`;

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
              <CalendarDays />
              <span>
                {formatearFecha(datos.fecha, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                {dias > 0 && <span className="sin-salto"> · faltan {dias} día{dias === 1 ? '' : 's'}</span>}
                {dias === 0 && <span className="sin-salto"> · ¡es hoy!</span>}
              </span>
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

            {enPreparacion && (
              <>
                <p className="texto-suave">
                  Cada participante debe abrir su invitación y generar su enlace privado desde su propio teléfono.
                  Cuando todos estén registrados podrás iniciar el sorteo y cada quien verá su resultado al instante.
                </p>
                <BarraPaso etiqueta="Participantes registrados" valor={registrados} total={n} activo />
                <button
                  type="button"
                  className="btn btn-rojo btn-grande"
                  disabled={!todosRegistrados}
                  onClick={() => setDialogo('iniciar')}
                >
                  <Play /> Iniciar sorteo
                </button>
                {!todosRegistrados && (
                  <p className="ayuda-chica">
                    <Clock size={14} /> Faltan {n - registrados} persona{n - registrados === 1 ? '' : 's'} por registrarse.
                  </p>
                )}
                {anteriores.length > 0 && (
                  <div className="aviso aviso-error">
                    <AlertTriangle />
                    <p>
                      {anteriores.map((p) => p.nombre).join(', ')} se registr{anteriores.length === 1 ? 'ó' : 'aron'} con
                      una versión anterior de la app. Usa “Liberar” para que vuelva{anteriores.length === 1 ? '' : 'n'} a
                      registrarse con su invitación.
                    </p>
                  </div>
                )}
              </>
            )}

            {sorteoAnterior && (
              <div className="aviso aviso-error">
                <ShieldAlert />
                <p>
                  <strong>Este sorteo se inició con una versión anterior de la app</strong> y nadie podrá ver su
                  resultado. Reinícialo para volver a empezar: cada participante tendrá que registrarse de nuevo.
                </p>
              </div>
            )}

            {!enPreparacion && !sorteoAnterior && (
              <div className="sorteo-listo">
                <Gift />
                <div>
                  <h3>¡Sorteo realizado!</h3>
                  <p className="texto-suave">
                    Cada participante ya puede ver a quién le regala desde su enlace privado. Tú tampoco lo ves: cada
                    resultado se guardó cifrado con la llave de su dueño.
                  </p>
                  <BotonWhatsApp mensaje={mensajeSorteoListo} etiqueta="Avisar al grupo" chico />
                </div>
              </div>
            )}

            {!enPreparacion && !sorteoAnterior && (
              <p className="ayuda-chica">
                <KeyRound size={14} /> ¿Alguien perdió su enlace? Usa <strong>Reenviar</strong> junto a su nombre: si
                abre ese mensaje en el mismo celular y la misma app donde se registró, recupera su enlace sin reiniciar.
              </p>
            )}

            {!enPreparacion && !sorteoAnterior && <RecuperarPerdidos datos={datos} orden={orden} ayuda={ayuda.datos} />}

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
                const reg = vigente(p.pid);
                const regAnterior = Boolean(registro.datos?.[p.pid]) && !reg;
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
                      ) : regAnterior ? (
                        <span className="estado-enlace pendiente">
                          <AlertTriangle size={15} /> Versión anterior: libéralo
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
                      {enPreparacion && !reg && !regAnterior && (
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
                      {!enPreparacion && !sorteoAnterior && reg && (
                        <>
                          <BotonCopiar
                            texto={enlaceInvitacion(id, p.pid)}
                            etiqueta={`Copiar enlace de recuperación de ${p.nombre}`}
                            chico
                            soloIcono
                          />
                          <BotonWhatsApp mensaje={mensajeRecuperar(p)} etiqueta="Reenviar" chico />
                        </>
                      )}
                      {enPreparacion && (reg || regAnterior) && (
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
              Al iniciar, tu teléfono hace el sorteo en un instante y guarda el resultado de cada persona cifrado con
              su llave. Las parejas no se guardan ni se muestran, salvo los resultados que alguien decida mandarte
              para recuperar el de quien perdió su enlace.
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
        onConfirmar={() => accion(() => iniciarSorteo(id), '¡Sorteo realizado! Avisa a los participantes.')}
        onCancelar={() => setDialogo(null)}
      >
        Tu teléfono hará el sorteo ahora mismo y la lista de participantes quedará bloqueada. Cada persona podrá ver a
        quién le regala en cuanto abra su enlace privado, sin esperar a nadie.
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
      </ConfirmarDialogo>
    </div>
  );
}
