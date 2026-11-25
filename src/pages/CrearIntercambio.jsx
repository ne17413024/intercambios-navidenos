import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import FormularioIntercambio, { formularioVacio } from '../components/FormularioIntercambio.jsx';
import { crearIntercambio } from '../services/intercambios.js';
import { useToast } from '../hooks/useAuth.js';
import { mensajeError } from '../utils/errores.js';

export default function CrearIntercambio() {
  const navigate = useNavigate();
  const toast = useToast();
  const [enviando, setEnviando] = useState(false);

  const crear = async (datos) => {
    setEnviando(true);
    try {
      const id = await crearIntercambio(datos);
      toast.exito('¡Intercambio creado! Ahora comparte las invitaciones.');
      navigate(`/intercambios/${id}`, { replace: true });
    } catch (e) {
      toast.error(mensajeError(e, 'No se pudo crear el intercambio.'));
      setEnviando(false);
    }
  };

  return (
    <div className="contenedor-estrecho pagina">
      <Link to="/panel" className="volver">
        <ArrowLeft size={18} /> Mis intercambios
      </Link>
      <header className="encabezado-pagina aparecer">
        <h1>Nuevo intercambio</h1>
        <p className="texto-suave">Completa los datos básicos y agrega a quienes participarán.</p>
      </header>
      <FormularioIntercambio inicial={formularioVacio()} textoEnviar="Crear intercambio" onEnviar={crear} enviando={enviando} />
    </div>
  );
}
