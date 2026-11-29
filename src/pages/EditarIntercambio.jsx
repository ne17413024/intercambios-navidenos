import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import FormularioIntercambio from '../components/FormularioIntercambio.jsx';
import { nuevaClaveLocal } from '../components/EditorParticipantes.jsx';
import CargandoPagina from '../components/Cargando.jsx';
import ConfirmarDialogo from '../components/Modal.jsx';
import { useTiempoReal } from '../hooks/useTiempoReal.js';
import { useAuth, useToast } from '../hooks/useAuth.js';
import { actualizarIntercambio, leer } from '../services/intercambios.js';
import { ordenarParticipantes } from '../services/protocolo.js';
import { mensajeError } from '../utils/errores.js';
import { aListaEnlaces } from '../utils/enlaces.js';

export default function EditarIntercambio() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { usuario } = useAuth();
  const intercambio = useTiempoReal(`intercambios/${id}`);
  const [inicial, setInicial] = useState(null);
  const [registrados, setRegistrados] = useState(new Set());
  const [enviando, setEnviando] = useState(false);
  const [pendiente, setPendiente] = useState(null); // datos a guardar tras confirmar

  // Carga única (para no perder lo que el usuario está editando).
  useEffect(() => {
    if (!intercambio.datos || inicial) return;
    Promise.all([leer(`participantes/${id}`), leer(`registro/${id}`)]).then(([parts, reg]) => {
      const i = intercambio.datos;
      setRegistrados(new Set(Object.keys(reg || {})));
      setInicial({
        nombre: i.nombre,
        descripcion: i.descripcion || '',
        fecha: i.fecha,
        presupuestoMin: i.presupuestoMin ?? '',
        presupuestoMax: i.presupuestoMax ?? '',
        ideas: aListaEnlaces(i.ideas),
        participantes: ordenarParticipantes(parts).map((p) => ({ clave: nuevaClaveLocal(), pid: p.pid, nombre: p.nombre })),
      });
    });
  }, [intercambio.datos, inicial, id]);

  if (intercambio.cargando || (intercambio.datos && !inicial)) return <CargandoPagina />;
  if (!intercambio.datos || intercambio.datos.owner !== usuario.uid) return <Navigate to="/panel" replace />;

  const bloqueado = intercambio.datos.estado !== 'preparacion';
  const pidsIniciales = inicial.participantes.map((p) => p.pid);

  const guardar = async (datos) => {
    setEnviando(true);
    try {
      const actuales = new Set(datos.participantes.map((p) => p.pid).filter(Boolean));
      const eliminados = pidsIniciales.filter((pid) => !actuales.has(pid));
      await actualizarIntercambio(id, datos, { editarParticipantes: !bloqueado, eliminados });
      toast.exito('Cambios guardados');
      navigate(`/intercambios/${id}`);
    } catch (e) {
      toast.error(mensajeError(e, 'No se pudieron guardar los cambios.'));
      setEnviando(false);
    }
  };

  const intentarGuardar = (datos) => {
    const actuales = new Set(datos.participantes.map((p) => p.pid).filter(Boolean));
    const eliminadosRegistrados = pidsIniciales.filter((pid) => !actuales.has(pid) && registrados.has(pid));
    if (!bloqueado && eliminadosRegistrados.length) setPendiente(datos);
    else guardar(datos);
  };

  return (
    <div className="contenedor-estrecho pagina">
      <Link to={`/intercambios/${id}`} className="volver">
        <ArrowLeft size={18} /> Volver al intercambio
      </Link>
      <header className="encabezado-pagina aparecer">
        <h1>Editar intercambio</h1>
        <p className="texto-suave">{intercambio.datos.nombre}</p>
      </header>
      <FormularioIntercambio
        inicial={inicial}
        textoEnviar="Guardar cambios"
        onEnviar={intentarGuardar}
        enviando={enviando}
        bloquearParticipantes={bloqueado}
        registrados={registrados}
      />
      <ConfirmarDialogo
        abierto={Boolean(pendiente)}
        titulo="Eliminar participantes registrados"
        textoBoton="Eliminar y guardar"
        onConfirmar={async () => {
          const d = pendiente;
          setPendiente(null);
          await guardar(d);
        }}
        onCancelar={() => setPendiente(null)}
      >
        Algunas personas que quitaste ya habían generado su enlace privado. Su registro se borrará y su enlace dejará de
        funcionar.
      </ConfirmarDialogo>
    </div>
  );
}
