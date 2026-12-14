import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  Gift, Lock, ShieldAlert, Hourglass, CalendarDays, Wallet, Sparkles, RefreshCw, EyeOff, Heart, Lightbulb, Save,
  HandHeart, Check,
} from 'lucide-react';
import LayoutParticipante from '../layouts/LayoutParticipante.jsx';
import CargandoPagina from '../components/Cargando.jsx';
import GuardarEnlace from '../components/GuardarEnlace.jsx';
import { EditorEnlaces, ListaEnlaces } from '../components/Enlaces.jsx';
import { Spinner } from '../components/Cargando.jsx';
import { useEnlacePrivado } from '../hooks/useEnlacePrivado.js';
import { useTiempoReal } from '../hooks/useTiempoReal.js';
import { guardarDeseos, enviarAyuda, retirarAyuda } from '../services/participacion.js';
import { aListaEnlaces } from '../utils/enlaces.js';
import { useToast } from '../hooks/useAuth.js';
import { formatearFecha, textoPresupuesto } from '../utils/formato.js';
import { mensajeError } from '../utils/errores.js';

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

/**
 * Si alguien perdió su enlace, el organizador puede pedir a los demás que le
 * digan a quién le regalan para deducir por descarte el resultado que falta.
 */
function AyudarOrganizador({ id, pid, destino, enviado }) {
  const toast = useToast();
  const [ocupado, setOcupado] = useState(false);
  const yaEnviado = enviado === destino.pid;

  const cambiar = async () => {
    setOcupado(true);
    try {
      if (yaEnviado) {
        await retirarAyuda(id, pid);
        toast.exito('Retiraste tu resultado');
      } else {
        await enviarAyuda(id, pid, destino.pid);
        toast.exito('¡Gracias! El organizador ya lo recibió');
      }
    } catch (e) {
      toast.error(mensajeError(e, 'No se pudo enviar. Intenta de nuevo.'));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="aviso aviso-info ayudar-organizador">
      <HandHeart />
      <div className="pila" style={{ gap: '0.5rem' }}>
        {yaEnviado ? (
          <p>
            <Check size={15} /> <strong>Ya le mandaste tu resultado al organizador.</strong> Con eso podrá ayudar a
            quien perdió su enlace.
          </p>
        ) : (
          <p>
            <strong>¿Alguien del grupo perdió su enlace?</strong> Si el organizador te lo pidió, toca el botón: le dirás
            solo al organizador a quién le regalas y así podrá saber, por descarte, a quién le toca a quien lo perdió. Nadie más
            lo verá.
          </p>
        )}
        <button type="button" className={`btn ${yaEnviado ? 'btn-fantasma' : 'btn-primario'} btn-chico`} onClick={cambiar} disabled={ocupado}>
          {ocupado ? <Spinner /> : yaEnviado ? <EyeOff /> : <HandHeart />}
          {yaEnviado ? 'Retirar mi resultado' : 'Ayudar al organizador'}
        </button>
      </div>
    </div>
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

function Revelacion({ id, pid, descubrir, intercambio, nombrePropio, deseos, ayudaEnviada }) {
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
        <AyudarOrganizador id={id} pid={pid} destino={destino} enviado={ayudaEnviada} />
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
  const { boveda, errorApertura, cargando, intercambio, orden, n, registrados, etapa, descubrir } = useEnlacePrivado(id, token);
  // Se lee la lista completa (no solo la del destinatario) para no revelar a quién le toca.
  const deseos = useTiempoReal(boveda ? `deseos/${id}` : null);
  const ayuda = useTiempoReal(boveda && etapa === 'listo' ? `ayuda/${id}/${boveda.pid}` : null);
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

  if (cargando || deseos.cargando) {
    return (
      <LayoutParticipante>
        <CargandoPagina texto="Abriendo tu credencial privada…" />
      </LayoutParticipante>
    );
  }

  const yo = orden.find((p) => p.pid === boveda.pid);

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

        {etapa === 'sinResultado' && (
          <div className="aviso aviso-error">
            <ShieldAlert />
            <p>
              Este sorteo se hizo con una versión anterior de la app y tu resultado no se puede abrir. Pide al
              organizador que lo reinicie; después tendrás que registrarte de nuevo.
            </p>
          </div>
        )}

        {etapa === 'inscripcion' && (
          <>
            <div className="aviso aviso-info">
              <Hourglass />
              <p>
                Ya estás registrado. En cuanto el organizador inicie el sorteo, aquí mismo verás a quién le regalas:
                no tienes que esperar a nadie más.
              </p>
            </div>
            <p className="texto-suave centro">
              {registrados} de {n} participantes registrados
            </p>
          </>
        )}

        {etapa === 'listo' && (
          <Revelacion
            id={id}
            pid={boveda.pid}
            descubrir={descubrir}
            intercambio={intercambio}
            nombrePropio={yo.nombre}
            deseos={deseos.datos}
            ayudaEnviada={ayuda.datos}
          />
        )}

        {etapa !== 'sinResultado' && <MiListaDeseos id={id} pid={boveda.pid} guardada={misDeseos} />}

        {etapa !== 'sinResultado' && (
          <details className="detalles-enlace" open={etapa === 'inscripcion'}>
            <summary>Guardar mi enlace privado</summary>
            <GuardarEnlace id={id} token={token} nombreIntercambio={intercambio.nombre} compacto />
          </details>
        )}
      </div>
    </LayoutParticipante>
  );
}
