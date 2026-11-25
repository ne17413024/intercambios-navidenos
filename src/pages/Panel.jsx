import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, CalendarDays, Users, Eye, Pencil, Share2, Trash2, Gift } from 'lucide-react';
import { useAuth, useToast } from '../hooks/useAuth.js';
import { useTiempoReal } from '../hooks/useTiempoReal.js';
import { escucharMisIntercambios, eliminarIntercambio } from '../services/intercambios.js';
import EstadoInsignia from '../components/EstadoInsignia.jsx';
import EstadoVacio from '../components/EstadoVacio.jsx';
import ConfirmarDialogo from '../components/Modal.jsx';
import { copiarTexto } from '../components/BotonesCompartir.jsx';
import { estadoVisible } from '../utils/estado.js';
import { formatearFecha, diasRestantes, enlaceGeneral, textoPresupuesto } from '../utils/formato.js';
import { mensajeError } from '../utils/errores.js';

function saludo() {
  const h = new Date().getHours();
  if (h < 12) return 'Buenos días';
  if (h < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

function TarjetaIntercambio({ intercambio, onEliminar }) {
  const toast = useToast();
  const navigate = useNavigate();
  const participantes = useTiempoReal(`participantes/${intercambio.id}`);
  const marcas = useTiempoReal(`sorteo/${intercambio.id}/marcas`);
  const alertas = useTiempoReal(`sorteo/${intercambio.id}/alertas`);
  const n = Object.keys(participantes.datos || {}).length;
  const estado = estadoVisible(intercambio, n, marcas.datos, alertas.datos);
  const dias = diasRestantes(intercambio.fecha);
  const presupuesto = textoPresupuesto(intercambio.presupuestoMin, intercambio.presupuestoMax);

  const compartir = async () => {
    if (await copiarTexto(enlaceGeneral(intercambio.id))) toast.exito('Enlace general copiado');
  };

  return (
    <article className="tarjeta-intercambio aparecer">
      <div className="tarjeta-intercambio-cabecera">
        <EstadoInsignia estado={estado} />
        {dias !== null && dias >= 0 && (
          <span className="cuenta-regresiva">{dias === 0 ? '¡Es hoy!' : `Faltan ${dias} día${dias === 1 ? '' : 's'}`}</span>
        )}
      </div>
      <Link to={`/intercambios/${intercambio.id}`} className="tarjeta-intercambio-titulo">
        <h3>{intercambio.nombre}</h3>
      </Link>
      <ul className="datos-intercambio">
        <li>
          <CalendarDays /> {formatearFecha(intercambio.fecha)}
        </li>
        <li>
          <Users /> {participantes.cargando ? '…' : `${n} participante${n === 1 ? '' : 's'}`}
        </li>
        {presupuesto && (
          <li>
            <Gift /> {presupuesto}
          </li>
        )}
      </ul>
      <div className="tarjeta-intercambio-acciones">
        <button type="button" className="btn btn-primario btn-chico" onClick={() => navigate(`/intercambios/${intercambio.id}`)}>
          <Eye /> Ver
        </button>
        <button type="button" className="btn btn-fantasma btn-icono" onClick={() => navigate(`/intercambios/${intercambio.id}/editar`)} aria-label="Editar" title="Editar">
          <Pencil />
        </button>
        <button type="button" className="btn btn-fantasma btn-icono" onClick={compartir} aria-label="Copiar enlace general" title="Copiar enlace general">
          <Share2 />
        </button>
        <button type="button" className="btn btn-fantasma btn-icono quitar" onClick={() => onEliminar(intercambio)} aria-label="Eliminar" title="Eliminar">
          <Trash2 />
        </button>
      </div>
    </article>
  );
}

export default function Panel() {
  const { usuario, nombre } = useAuth();
  const toast = useToast();
  const [lista, setLista] = useState(null);
  const [aEliminar, setAEliminar] = useState(null);

  useEffect(
    () =>
      escucharMisIntercambios(
        usuario.uid,
        (l) => setLista(l.sort((a, b) => (a.fecha < b.fecha ? -1 : 1))),
        (e) => {
          toast.error(mensajeError(e, 'No se pudieron cargar tus intercambios.'));
          setLista([]);
        },
      ),
    [usuario.uid, toast],
  );

  const eliminar = async () => {
    try {
      await eliminarIntercambio(aEliminar.id);
      toast.exito('Intercambio eliminado');
      setAEliminar(null);
    } catch (e) {
      toast.error(mensajeError(e, 'No se pudo eliminar el intercambio.'));
    }
  };

  return (
    <div className="contenedor pagina">
      <section className="bienvenida aparecer">
        <div>
          <p className="bienvenida-saludo">{saludo()},</p>
          <h1>{nombre || 'organizador'} 🎄</h1>
          <p className="texto-suave">Aquí tienes todos tus intercambios. ¿Organizamos uno nuevo?</p>
        </div>
        <Link to="/intercambios/nuevo" className="btn btn-rojo btn-grande">
          <Plus /> Nuevo intercambio
        </Link>
      </section>

      {lista === null ? (
        <div className="rejilla-intercambios">
          {[0, 1, 2].map((i) => (
            <div key={i} className="esqueleto" style={{ height: 230 }} />
          ))}
        </div>
      ) : lista.length === 0 ? (
        <EstadoVacio
          titulo="Tu árbol aún no tiene regalos"
          accion={
            <Link to="/intercambios/nuevo" className="btn btn-rojo">
              <Plus /> Crear mi primer intercambio
            </Link>
          }
        >
          Crea tu primer intercambio, agrega a los participantes y comparte las invitaciones.
        </EstadoVacio>
      ) : (
        <div className="rejilla-intercambios">
          {lista.map((i) => (
            <TarjetaIntercambio key={i.id} intercambio={i} onEliminar={setAEliminar} />
          ))}
        </div>
      )}

      <ConfirmarDialogo
        abierto={Boolean(aEliminar)}
        titulo="¿Eliminar este intercambio?"
        textoBoton="Eliminar"
        onConfirmar={eliminar}
        onCancelar={() => setAEliminar(null)}
      >
        Se borrarán <strong>{aEliminar?.nombre}</strong>, sus participantes y todos los enlaces privados. Esta acción no se
        puede deshacer.
      </ConfirmarDialogo>
    </div>
  );
}
