import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, UserRound, Lock } from 'lucide-react';
import LayoutAuth from '../layouts/LayoutAuth.jsx';
import Campo from '../components/Campo.jsx';
import BotonGoogle, { Separador } from '../components/BotonGoogle.jsx';
import { Spinner } from '../components/Cargando.jsx';
import CasillaTerminos from '../components/CasillaTerminos.jsx';
import { registrarUsuario } from '../services/auth.js';
import { useAuth, useToast } from '../hooks/useAuth.js';
import { mensajeError } from '../utils/errores.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Registro() {
  const navigate = useNavigate();
  const toast = useToast();
  const { setPerfil } = useAuth();
  const [f, setF] = useState({ nombre: '', email: '', password: '', confirmar: '' });
  const [acepta, setAcepta] = useState(false);
  const [errorTerminos, setErrorTerminos] = useState(null);
  const faltaAceptar = () => {
    if (acepta) return false;
    setErrorTerminos('Para crear tu cuenta debes aceptar los Términos y el Aviso de privacidad.');
    return true;
  };
  const [errores, setErrores] = useState({});
  const [enviando, setEnviando] = useState(false);

  const cambiar = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const validar = () => {
    const e = {};
    if (!f.nombre.trim()) e.nombre = 'Escribe tu nombre.';
    else if (f.nombre.trim().length > 60) e.nombre = 'Máximo 60 caracteres.';
    if (!EMAIL.test(f.email.trim())) e.email = 'Escribe un correo válido.';
    if (f.password.length < 6) e.password = 'Usa al menos 6 caracteres.';
    if (f.confirmar !== f.password) e.confirmar = 'Las contraseñas no coinciden.';
    return e;
  };

  const enviar = async (e) => {
    e.preventDefault();
    const errs = validar();
    setErrores(errs);
    const sinAceptar = faltaAceptar();
    if (Object.keys(errs).length || sinAceptar) return;
    setEnviando(true);
    try {
      const nombre = f.nombre.trim();
      const { perfil } = await registrarUsuario({ nombre, email: f.email, password: f.password, aceptaTerminos: acepta });
      setPerfil(perfil);
      toast.exito(`¡Bienvenido, ${nombre}! Tu cuenta está lista.`);
      navigate('/panel', { replace: true });
    } catch (err) {
      toast.error(mensajeError(err, 'No se pudo crear la cuenta.'));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <LayoutAuth titulo="Crea tu cuenta" subtitulo="Organiza intercambios ilimitados en minutos." avisoLegal={false}>
      <CasillaTerminos
        marcada={acepta}
        onChange={(v) => {
          setAcepta(v);
          setErrorTerminos(null);
        }}
        error={errorTerminos}
      />
      <div className="acceso-social">
        <BotonGoogle texto="Registrarme con Google" aceptaTerminos={acepta} antes={() => !faltaAceptar()} />
        <Separador texto="o con tu correo" />
      </div>
      <form className="pila" onSubmit={enviar} noValidate>
        <Campo etiqueta="Nombre" icono={UserRound} value={f.nombre} onChange={cambiar('nombre')} error={errores.nombre} autoComplete="name" maxLength={60} />
        <Campo etiqueta="Correo electrónico" tipo="email" icono={Mail} value={f.email} onChange={cambiar('email')} error={errores.email} autoComplete="email" />
        <Campo etiqueta="Contraseña" tipo="password" icono={Lock} value={f.password} onChange={cambiar('password')} error={errores.password} autoComplete="new-password" />
        <Campo etiqueta="Confirmar contraseña" tipo="password" icono={Lock} value={f.confirmar} onChange={cambiar('confirmar')} error={errores.confirmar} autoComplete="new-password" />
        <button type="submit" className="btn btn-rojo btn-grande btn-bloque" disabled={enviando}>
          {enviando && <Spinner />} Crear cuenta
        </button>
      </form>
      <p className="auth-alterno">
        ¿Ya tienes cuenta? <Link to="/iniciar-sesion">Inicia sesión</Link>
      </p>
    </LayoutAuth>
  );
}
