import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import Logo from '../components/Logo.jsx';
import PieLegal from '../components/PieLegal.jsx';
import { ACTUALIZADO, legalConfigurado } from '../utils/legal.js';

/** Plantilla sencilla para el aviso de privacidad y los términos. */
export default function LayoutLegal({ titulo, children }) {
  useEffect(() => {
    document.title = `${titulo} · Intercambios Navideños`;
    window.scrollTo(0, 0);
    return () => {
      document.title = 'Intercambios Navideños';
    };
  }, [titulo]);

  return (
    <div className="layout-legal">
      <header className="legal-cabecera">
        <div className="contenedor-estrecho">
          <Logo />
        </div>
      </header>
      <main className="contenedor-estrecho pagina">
        <article className="tarjeta legal aparecer">
          <h1>{titulo}</h1>
          <p className="texto-suave">Última actualización: {ACTUALIZADO}</p>
          {!legalConfigurado && (
            <div className="aviso aviso-oro">
              <AlertTriangle />
              <p>
                Este sitio aún no configuró quién es el responsable ni su correo de contacto
                (<code>VITE_RESPONSABLE_NOMBRE</code> y <code>VITE_CONTACTO_EMAIL</code>).
              </p>
            </div>
          )}
          {children}
        </article>
        <p className="centro">
          <Link to="/">Volver al inicio</Link>
        </p>
      </main>
      <PieLegal />
    </div>
  );
}
