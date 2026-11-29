import { Link } from 'react-router-dom';

/** Pie con enlaces al aviso de privacidad y a los términos. */
export default function PieLegal({ claro = false, texto = 'Hecho con cariño para estas fiestas · Intercambios Navideños' }) {
  return (
    <footer className={claro ? 'participante-pie' : 'pie'}>
      <div className="contenedor">
        {texto && <span>{texto}</span>}
        <nav className="pie-enlaces" aria-label="Información legal">
          <Link to="/privacidad">Aviso de privacidad</Link>
          <span aria-hidden>·</span>
          <Link to="/terminos">Términos de uso</Link>
        </nav>
      </div>
    </footer>
  );
}
