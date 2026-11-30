import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  Gift, Lock, ShieldAlert, Hourglass, CheckCircle2, Loader2, CalendarDays, Wallet, Sparkles, RefreshCw, EyeOff, Shuffle,
  Heart, Lightbulb, Save,
} from 'lucide-react';
import LayoutParticipante from '../layouts/LayoutParticipante.jsx';
import CargandoPagina from '../components/Cargando.jsx';
import GuardarEnlace from '../components/GuardarEnlace.jsx';
import { EditorEnlaces, ListaEnlaces } from '../components/Enlaces.jsx';
import { Spinner } from '../components/Cargando.jsx';
import { useCeremonia } from '../hooks/useCeremonia.js';
import { useTiempoReal } from '../hooks/useTiempoReal.js';
import { guardarDeseos } from '../services/participacion.js';
import { aListaEnlaces } from '../utils/enlaces.js';
import { useToast } from '../hooks/useAuth.js';
import { formatearFecha, textoPresupuesto } from '../utils/formato.js';
import { mensajeError } from '../utils/errores.js';

function PasoCeremonia({ titulo, hecho, activo, detalle }) {
  return (
    <li className={`paso-ceremonia ${hecho ? 'hecho' : ''} ${activo ? 'activo' : ''}`}>
      <span className="paso-ceremonia-icono">
        {hecho ? <CheckCircle2 /> : activo ? <Loader2 className="girando" /> : <Hourglass />}
      </span>
      <div>
        <strong>{titulo}</strong>
        {detalle && <span className="texto-suave">{detalle}</span>}
      </div>
    </li>
  );
}

/** Lista de deseos propia: se puede editar en cualquier momento. */
function MiListaDeseos({ id, pid, guardada }) {
  const toast = useToast();
  const clave = JSON.stringify(guardada);
  const [lista, setLista] = useState(guardada);
  const [guardando, setGuardando] = useState(false);
  const cambiada = JSON.stringify(lista) !== clave;

  // Si cambia en otro dispositivo y aquí no hay cambios sin guardar, se actualiza.
  const claveAnterior = useRef(clave);
  useEffect(() => {
    const previa = claveAnterior.current;
    claveAnterior.current = clave;
    setLista((actual) => (JSON.stringify(actual) === previa ? JSON.parse(clave) : actual));
  }, [clave]);

  const guardar = async () => {
    setGuardando(true);
    try {
      await guardarDeseos(id, pid, lista);
      toast.exito(lista.length ? 'Lista de deseos guardada' : 'Lista de deseos vacía');
    } catch (e) {
      toast.error(mensajeError(e, 'No se pudo guardar tu lista de deseos.'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <details className="detalles-enlace mis-deseos">
      <summary>
        <Heart size={16} /> Mi lista de deseos {guardada.length > 0 && <span className="texto-suave">({guardada.length})</span>}
      </summary>
      <p className="texto-suave">
        Opcional: pega enlaces de productos que te gustaría recibir. Quien te regale los verá al descubrir su resultado.
        Ojo: cualquier persona del intercambio puede verlos, pero nadie sabe quién te regala.
      </p>
      <EditorEnlaces lista={lista} onChange={setLista} deshabilitado={guardando} />
      {cambiada && (
        <button type="button" className="btn btn-rojo btn-bloque" onClick={guardar} disabled={guardando}>
          {guardando ? <Spinner /> : <Save />} Guardar mi lista
        </button>
      )}
    </details>
  );
}

function IdeasRegalo({ deseos, ideas }) {
  if (!deseos.length && !ideas.length) return null;
  return (
    <div className="ideas-regalo">
      {deseos.length > 0 && (
        <div className="indicaciones-regalo">
          <span className="etiqueta">
            <Heart size={14} /> Su lista de deseos
          </span>
          <ListaEnlaces enlaces={deseos} />
        </div>
      )}
      {ideas.length > 0 && (
        <div className="indicaciones-regalo">
          <span className="etiqueta">
            <Lightbulb size={14} /> Ideas del organizador
          </span>
          <ListaEnlaces enlaces={ideas} />
        </div>
      )}
    </div>
  );
}

function Revelacion({ descubrir, intercambio, nombrePropio, deseos }) {
  const toast = useToast();
  const [fase, setFase] = useState('cerrado'); // cerrado | abriendo | abierto
  const [destino, setDestino] = useState(null);
  const presupuesto = textoPresupuesto(intercambio.presupuestoMin, intercambio.presupuestoMax);

  const abrir = async () => {
    setFase('abriendo');
    try {
      const [persona] = await Promise.all([descubrir(), new Promise((r) => setTimeout(r, 1900))]);
      setDestino(persona);
      setFase('abierto');
    } catch (e) {
      setFase('cerrado');
      toast.error(mensajeError(e, 'No se pudo descifrar tu resultado.'));
    }
  };

  const ocultar = () => {
    setDestino(null); // el resultado no se guarda en ningún lugar
    setFase('cerrado');
  };

  if (fase === 'abierto') {
    return (
      <div className="revelado">
        <div className="confeti" aria-hidden>
          {Array.from({ length: 24 }, (_, i) => (
            <span key={i} style={{ '--i': i }} />
          ))}
        </div>
        <span className="etiqueta-dorada">
          <Sparkles size={15} /> {nombrePropio}, te toca regalarle a…
        </span>
        <h2 className="nombre-destino">{destino.nombre}</h2>
        <div className="detalles-regalo">
          <span>
            <CalendarDays /> {formatearFecha(intercambio.fecha)}
          </span>
          {presupuesto && (
            <span>
              <Wallet /> {presupuesto}
            </span>
          )}
        </div>
        {intercambio.descripcion && (
          <div className="indicaciones-regalo">
            <span className="etiqueta">¿Qué regalar?</span>
            <p>{intercambio.descripcion}</p>
          </div>
        )}
        <IdeasRegalo deseos={aListaEnlaces(deseos?.[destino.pid])} ideas={aListaEnlaces(intercambio.ideas)} />
        <p className="texto-suave">¡Shhh! Es un secreto. Puedes volver a consultarlo cuando quieras con tu enlace.</p>
        <button type="button" className="btn btn-secundario" onClick={ocultar}>
          <EyeOff /> Ocultar
        </button>
      </div>
    );
  }

  return (
    <div className="por-revelar">
      <span className="etiqueta-dorada">
        <Sparkles size={15} /> ¡El sorteo está listo!
      </span>
      <h2>¡Llegó el momento de descubrir tu regalo!</h2>
      <button
        type="button"
        className={`caja-regalo ${fase === 'abriendo' ? 'abriendo' : ''}`}
        onClick={abrir}
        disabled={fase === 'abriendo'}
        aria-label="Descubrir a quién le toca"
      >
        <span className="caja-tapa" />
        <span className="caja-cuerpo" />
        <span className="caja-lazo" />
      </button>
      <button type="button" className="btn btn-rojo btn-grande" onClick={abrir} disabled={fase === 'abriendo'}>
        {fase === 'abriendo' ? <RefreshCw className="girando" /> : <Gift />}
        {fase === 'abriendo' ? 'Descifrando en tu dispositivo…' : 'Descubrir a quién le toca'}
      </button>
    </div>
  );
}

export default function Resultado() {
  const { id } = useParams();
  const { hash } = useLocation();
  const token = decodeURIComponent(hash.replace(/^#/, ''));
  const { boveda, errorApertura, cargando, estado, trabajando, errorPaso, descubrir } = useCeremonia(id, token);
  // Se lee la lista completa (no solo la del destinatario) para no revelar a quién le toca.
  const deseos = useTiempoReal(boveda ? `deseos/${id}` : null);
  const misDeseos = useMemo(() => aListaEnlaces(deseos.datos?.[boveda?.pid]), [deseos.datos, boveda?.pid]);

  useEffect(() => {
    document.title = 'Tu enlace privado · Intercambios Navideños';
    return () => {
      document.title = 'Intercambios Navideños';
    };
  }, []);

  if (errorApertura) {
    return (
      <LayoutParticipante>
        <div className="tarjeta-participante aparecer">
          <div className="icono-circular rojo">
            <Lock />
          </div>
          <h1>No pudimos abrir tu enlace</h1>
          <p className="texto-suave">{errorApertura}</p>
          <Link to={`/intercambio/${id}`} className="btn btn-primario">
            Ir a la página del intercambio
          </Link>
        </div>
      </LayoutParticipante>
    );
  }

  if (cargando || !estado || deseos.cargando) {
    return (
      <LayoutParticipante>
        <CargandoPagina texto="Abriendo tu credencial privada…" />
      </LayoutParticipante>
    );
  }

  const { intercambio, orden, etapa, n } = estado;
  const yo = orden.find((p) => p.pid === boveda.pid);
  const marcas = estado.marcas || {};
  const mias = marcas[boveda.pid] || {};
  const barajado = estado.enCadena?.[boveda.pid] !== undefined;
  const otrosPendientes = estado.pendientes.filter((p) => p.pid !== boveda.pid);
  const miPasoListo =
    etapa === 'cadena' ? barajado : etapa === 'partes' ? mias.parte : etapa === 'sellado' ? mias.dc : false;

  if (!intercambio || !yo) {
    return (
      <LayoutParticipante>
        <div className="tarjeta-participante aparecer">
          <div className="icono-circular rojo">
            <Lock />
          </div>
          <h1>Enlace no válido</h1>
          <p className="texto-suave">Ya no formas parte de este intercambio o fue eliminado.</p>
        </div>
      </LayoutParticipante>
    );
  }

  return (
    <LayoutParticipante>
      <div className="tarjeta-participante ancha aparecer">
        <div className="participante-encabezado">
          <span className="etiqueta-dorada">{intercambio.nombre}</span>
          <h1 className="saludo-participante">¡Hola, {yo.nombre}! 🎄</h1>
        </div>

        {etapa === 'alerta' && (
          <div className="aviso aviso-error">
            <ShieldAlert />
            <p>
              Se detectó una inconsistencia en el sorteo y se detuvo para proteger los resultados. El organizador debe
              reiniciarlo; después tendrás que registrarte de nuevo.
            </p>
          </div>
        )}

        {etapa === 'inscripcion' && (
          <>
            <div className="aviso aviso-info">
              <Hourglass />
              <p>
                {barajado
                  ? 'Ya estás registrado y tu parte de la mezcla está lista. Cuando el organizador inicie el sorteo, abre este enlace otra vez; no hace falta que coincidas con nadie.'
                  : 'Ya estás registrado. Preparando tu parte de la mezcla… deja esta página abierta unos segundos.'}
              </p>
            </div>
            <p className="texto-suave centro">
              {estado.registrados} de {n} participantes registrados
            </p>
          </>
        )}

        {['cadena', 'partes', 'sellado'].includes(etapa) && (
          <div className="ceremonia">
            <div className="ceremonia-cabecera">
              <Shuffle className={trabajando ? 'girando-lento' : ''} />
              <div>
                <h2>Sorteo en curso</h2>
                <p className="texto-suave">
                  {miPasoListo
                    ? 'Tu parte de este paso ya está lista. Puedes cerrar esta página y volver más tarde: nadie tiene que estar conectado al mismo tiempo.'
                    : 'Tu dispositivo está haciendo su parte; tarda unos segundos.'}
                </p>
              </div>
            </div>
            <ol className="pasos-ceremonia">
              <PasoCeremonia
                titulo="Mezcla secreta"
                hecho={estado.barajados === n}
                activo={etapa === 'cadena'}
                detalle={`${estado.barajados}/${n} listos`}
              />
              <PasoCeremonia
                titulo="Descifrado conjunto"
                hecho={mias.parte}
                activo={etapa === 'partes'}
                detalle={`${estado.partes}/${n} listos`}
              />
              <PasoCeremonia
                titulo="Sellado de resultados"
                hecho={mias.dc}
                activo={etapa === 'sellado'}
                detalle={`${estado.sellos}/${n} listos`}
              />
            </ol>
            {otrosPendientes.length > 0 && (
              <p className="esperando-a">
                Falta que abran su enlace: <strong>{otrosPendientes.map((p) => p.nombre).join(', ')}</strong>.
                {miPasoListo && ' Vuelve cuando quieras para ver tu resultado.'}
              </p>
            )}
            {errorPaso && <p className="error-campo">{errorPaso}</p>}
          </div>
        )}

        {etapa === 'listo' && (
          <Revelacion descubrir={descubrir} intercambio={intercambio} nombrePropio={yo.nombre} deseos={deseos.datos} />
        )}

        {etapa !== 'alerta' && <MiListaDeseos id={id} pid={boveda.pid} guardada={misDeseos} />}

        {etapa !== 'alerta' && (
          <details className="detalles-enlace" open={etapa === 'inscripcion'}>
            <summary>Guardar mi enlace privado</summary>
            <GuardarEnlace id={id} token={token} nombreIntercambio={intercambio.nombre} compacto />
          </details>
        )}
      </div>
    </LayoutParticipante>
  );
}
