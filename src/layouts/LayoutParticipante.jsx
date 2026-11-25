import Logo from '../components/Logo.jsx';
import Nieve from '../components/Nieve.jsx';

export default function LayoutParticipante({ children }) {
  return (
    <div className="layout-participante">
      <Nieve cantidad={46} />
      <header className="participante-cabecera">
        <Logo claro />
      </header>
      <main className="participante-principal">{children}</main>
      <footer className="participante-pie">Tu resultado se descifra solo en este dispositivo.</footer>
    </div>
  );
}
