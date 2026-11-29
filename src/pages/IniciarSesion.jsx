import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Mail, Lock } from 'lucide-react';
import LayoutAuth from '../layouts/LayoutAuth.jsx';
import Campo from '../components/Campo.jsx';
import BotonGoogle, { Separador } from '../components/BotonGoogle.jsx';
import { Spinner } from '../components/Cargando.jsx';
import { iniciarSesion } from '../services/auth.js';
import { useToast } from '../hooks/useAuth.js';
import { mensajeError } from '../utils/errores.js';

export default function IniciarSesion() {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errores, setErrores] = useState({});
  const [enviando, setEnviando] = useState(false);
  const desde = location.state?.desde;
  const destinoSeguro = typeof desde === 'string' && desde.startsWith('/') && !desde.startsWith('//') ? desde : '/panel';

  const enviar = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!email.trim()) errs.email = 'Escribe tu correo.';
    if (!password) errs.password = 'Escribe tu contraseña.';
    setErrores(errs);
    if (Object.keys(errs).length) return;
    setEnviando(true);
    try {
      await iniciarSesion(email, password);
      toast.exito('¡Qué gusto verte de nuevo!');
      navigate(destinoSeguro, { replace: true });
    } catch (err) {
      toast.error(mensajeError(err, 'No se pudo iniciar sesión.'));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <LayoutAuth titulo="Inicia sesión" subtitulo="Administra tus intercambios navideños.">
      <div className="acceso-social">
        <BotonGoogle destino={destinoSeguro} />
        <p className="auth-legal nota-google">
          ¿Aún no tienes cuenta? Antes de crearla te pediremos aceptar los términos y el aviso de privacidad.
        </p>
        <Separador texto="o con tu correo" />
      </div>
      <form className="pila" onSubmit={enviar} noValidate>
        <Campo etiqueta="Correo electrónico" tipo="email" icono={Mail} value={email} onChange={(e) => setEmail(e.target.value)} error={errores.email} autoComplete="email" />
        <Campo etiqueta="Contraseña" tipo="password" icono={Lock} value={password} onChange={(e) => setPassword(e.target.value)} error={errores.password} autoComplete="current-password" />
        <div className="fila-entre">
          <span />
          <Link to="/recuperar" className="enlace-chico">
            ¿Olvidaste tu contraseña?
          </Link>
        </div>
        <button type="submit" className="btn btn-primario btn-grande btn-bloque" disabled={enviando}>
          {enviando && <Spinner />} Entrar
        </button>
      </form>
      <p className="auth-alterno">
        ¿No tienes cuenta? <Link to="/registro">Regístrate gratis</Link>
      </p>
    </LayoutAuth>
  );
}
