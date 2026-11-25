import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, MailCheck, ArrowLeft } from 'lucide-react';
import LayoutAuth from '../layouts/LayoutAuth.jsx';
import Campo from '../components/Campo.jsx';
import { Spinner } from '../components/Cargando.jsx';
import { recuperarPassword } from '../services/auth.js';
import { useToast } from '../hooks/useAuth.js';
import { mensajeError } from '../utils/errores.js';

export default function Recuperar() {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Escribe un correo válido.');
    setError(null);
    setEnviando(true);
    try {
      await recuperarPassword(email);
      setEnviado(true);
    } catch (err) {
      // Por privacidad, no revelamos si el correo existe o no.
      if (err?.code === 'auth/user-not-found') setEnviado(true);
      else toast.error(mensajeError(err, 'No se pudo enviar el correo.'));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <LayoutAuth titulo="Recupera tu contraseña" subtitulo="Te enviaremos un enlace para crear una nueva.">
      {enviado ? (
        <div className="pila aparecer">
          <div className="aviso aviso-info">
            <MailCheck />
            <p>
              Si existe una cuenta con <strong>{email.trim()}</strong>, recibirás un correo con las instrucciones. Revisa
              también tu carpeta de spam.
            </p>
          </div>
          <Link to="/iniciar-sesion" className="btn btn-primario btn-bloque">
            Volver a iniciar sesión
          </Link>
        </div>
      ) : (
        <form className="pila" onSubmit={enviar} noValidate>
          <Campo etiqueta="Correo electrónico" tipo="email" icono={Mail} value={email} onChange={(e) => setEmail(e.target.value)} error={error} autoComplete="email" />
          <button type="submit" className="btn btn-primario btn-grande btn-bloque" disabled={enviando}>
            {enviando && <Spinner />} Enviar enlace
          </button>
        </form>
      )}
      <p className="auth-alterno">
        <Link to="/iniciar-sesion" className="fila" style={{ justifyContent: 'center', gap: '0.35rem' }}>
          <ArrowLeft size={16} /> Volver
        </Link>
      </p>
    </LayoutAuth>
  );
}
