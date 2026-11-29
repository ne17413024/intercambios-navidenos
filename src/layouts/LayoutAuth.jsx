import { Link } from 'react-router-dom';
import { Gift, ShieldCheck, Users } from 'lucide-react';
import Logo from '../components/Logo.jsx';
import Nieve from '../components/Nieve.jsx';

export default function LayoutAuth({ titulo, subtitulo, avisoLegal = true, children }) {
  return (
    <div className="layout-auth">
      <aside className="auth-lateral">
        <Nieve cantidad={40} />
        <div className="auth-lateral-contenido">
          <Logo claro />
          <div>
            <h2>La magia de regalar empieza con un buen sorteo.</h2>
            <ul className="auth-beneficios">
              <li>
                <Users /> Invita a tu familia, amigos o compañeros.
              </li>
              <li>
                <ShieldCheck /> Sorteo cifrado: ni el organizador conoce las parejas.
              </li>
              <li>
                <Gift /> Cada quien descubre en privado a quién le regala.
              </li>
            </ul>
          </div>
          <p className="auth-cita">“Esta Navidad, comparte la emoción de regalar.”</p>
        </div>
      </aside>
      <main className="auth-principal">
        <div className="auth-movil-logo">
          <Logo />
        </div>
        <div className="auth-tarjeta aparecer">
          <h1>{titulo}</h1>
          {subtitulo && <p className="texto-suave">{subtitulo}</p>}
          {children}
          {avisoLegal && (
            <p className="auth-legal">
              Consulta los <Link to="/terminos">Términos de uso</Link> y el{' '}
              <Link to="/privacidad">Aviso de privacidad</Link>.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
