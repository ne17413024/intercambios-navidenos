import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, UserRound, Mail, KeyRound, LogOut, Save, CalendarDays, Trash2, AlertTriangle } from 'lucide-react';
import Campo from '../components/Campo.jsx';
import DialogoEliminarCuenta from '../components/DialogoEliminarCuenta.jsx';
import { Spinner } from '../components/Cargando.jsx';
import ConfirmarDialogo from '../components/Modal.jsx';
import { useAuth, useToast } from '../hooks/useAuth.js';
import { actualizarNombre, cerrarSesion, recuperarPassword, tieneContrasena } from '../services/auth.js';
import { mensajeError } from '../utils/errores.js';

export default function Perfil() {
  const { usuario, nombre: nombreActual, setPerfil } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [nombre, setNombre] = useState(nombreActual);
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [enviandoCorreo, setEnviandoCorreo] = useState(false);
  const [confirmarSalida, setConfirmarSalida] = useState(false);
  const [eliminando, setEliminando] = useState(false);

  const cuentaEliminada = (cantidad) => {
    setEliminando(false);
    toast.info(
      cantidad
        ? `Tu cuenta y tus ${cantidad} intercambio${cantidad === 1 ? '' : 's'} se eliminaron. ¡Gracias por usar la app!`
        : 'Tu cuenta se eliminó. ¡Gracias por usar la app!',
    );
    navigate('/', { replace: true });
  };

  const desde = usuario?.metadata?.creationTime
    ? new Date(usuario.metadata.creationTime).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })
    : null;
  const cambio = nombre.trim() !== nombreActual;

  const guardar = async (e) => {
    e.preventDefault();
    const limpio = nombre.trim().replace(/\s+/g, ' ');
    if (!limpio) return setError('Escribe tu nombre.');
    if (limpio.length > 60) return setError('Máximo 60 caracteres.');
    setError(null);
    setGuardando(true);
    try {
      await actualizarNombre(limpio);
      setPerfil((p) => ({ ...p, nombre: limpio, email: usuario.email }));
      setNombre(limpio);
      toast.exito('Tu nombre se actualizó');
    } catch (err) {
      toast.error(mensajeError(err, 'No se pudo guardar tu nombre.'));
    } finally {
      setGuardando(false);
    }
  };

  const cambiarPassword = async () => {
    setEnviandoCorreo(true);
    try {
      await recuperarPassword(usuario.email);
      toast.exito(`Te enviamos un correo a ${usuario.email} para cambiar tu contraseña.`);
    } catch (err) {
      toast.error(mensajeError(err, 'No se pudo enviar el correo.'));
    } finally {
      setEnviandoCorreo(false);
    }
  };

  const salir = async () => {
    await cerrarSesion();
    toast.info('Sesión cerrada. ¡Felices fiestas!');
    navigate('/', { replace: true });
  };

  return (
    <div className="contenedor-estrecho pagina">
      <Link to="/panel" className="volver">
        <ArrowLeft size={18} /> Mis intercambios
      </Link>

      <header className="perfil-cabecera aparecer">
        <span className="avatar avatar-usuario avatar-grande">{(nombreActual || '?').charAt(0).toUpperCase()}</span>
        <div>
          <h1>{nombreActual || 'Mi perfil'}</h1>
          <p className="texto-suave fila" style={{ gap: '0.4rem' }}>
            <Mail size={16} /> {usuario?.email}
          </p>
          {desde && (
            <p className="texto-suave fila" style={{ gap: '0.4rem' }}>
              <CalendarDays size={16} /> Organizando intercambios desde {desde}
            </p>
          )}
        </div>
      </header>

      <div className="pila">
        <form className="tarjeta pila" onSubmit={guardar} noValidate>
          <h2 className="titulo-seccion">
            <UserRound /> Datos personales
          </h2>
          <Campo
            etiqueta="Nombre"
            icono={UserRound}
            value={nombre}
            onChange={(e) => {
              setNombre(e.target.value);
              setError(null);
            }}
            error={error}
            maxLength={60}
            autoComplete="name"
          />
          <Campo etiqueta="Correo electrónico" icono={Mail} value={usuario?.email || ''} disabled ayuda="El correo no se puede cambiar." />
          <div className="acciones-formulario">
            <button type="submit" className="btn btn-primario" disabled={!cambio || guardando}>
              {guardando ? <Spinner /> : <Save />} Guardar cambios
            </button>
          </div>
        </form>

        <section className="tarjeta pila">
          <h2 className="titulo-seccion">
            <KeyRound /> Seguridad
          </h2>
          {tieneContrasena(usuario) ? (
            <>
              <p className="texto-suave" style={{ margin: 0 }}>
                Te enviaremos un correo con un enlace para crear una contraseña nueva.
              </p>
              <div>
                <button type="button" className="btn btn-secundario" onClick={cambiarPassword} disabled={enviandoCorreo}>
                  {enviandoCorreo ? <Spinner /> : <KeyRound />} Cambiar contraseña
                </button>
              </div>
            </>
          ) : (
            <p className="texto-suave" style={{ margin: 0 }}>
              Entras con tu cuenta de <strong>Google</strong>. Tu contraseña y la verificación en dos pasos se administran
              desde tu cuenta de Google.
            </p>
          )}
        </section>

        <section className="tarjeta pila">
          <h2 className="titulo-seccion">
            <LogOut /> Sesión
          </h2>
          <p className="texto-suave" style={{ margin: 0 }}>
            Tus intercambios seguirán guardados. Podrás volver a entrar cuando quieras.
          </p>
          <div>
            <button type="button" className="btn btn-peligro" onClick={() => setConfirmarSalida(true)}>
              <LogOut /> Cerrar sesión
            </button>
          </div>
        </section>

        <section className="tarjeta pila zona-peligro">
          <h2 className="titulo-seccion">
            <AlertTriangle /> Zona de peligro
          </h2>
          <p className="texto-suave" style={{ margin: 0 }}>
            Elimina tu cuenta y <strong>todos los intercambios que creaste</strong>, incluidos sus participantes y
            sorteos. No se puede deshacer.
          </p>
          <div>
            <button type="button" className="btn btn-rojo" onClick={() => setEliminando(true)}>
              <Trash2 /> Eliminar mi cuenta
            </button>
          </div>
        </section>
      </div>

      <DialogoEliminarCuenta
        abierto={eliminando}
        usuario={usuario}
        onCancelar={() => setEliminando(false)}
        onEliminada={cuentaEliminada}
      />

      <ConfirmarDialogo
        abierto={confirmarSalida}
        titulo="¿Cerrar sesión?"
        tono="oro"
        textoBoton="Cerrar sesión"
        onConfirmar={salir}
        onCancelar={() => setConfirmarSalida(false)}
      >
        Tendrás que iniciar sesión de nuevo para administrar tus intercambios.
      </ConfirmarDialogo>
    </div>
  );
}
