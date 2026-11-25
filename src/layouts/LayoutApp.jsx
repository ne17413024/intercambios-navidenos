import { Outlet, NavLink } from 'react-router-dom';
import { LayoutGrid } from 'lucide-react';
import Logo from '../components/Logo.jsx';
import { useAuth } from '../hooks/useAuth.js';

export default function LayoutApp() {
  const { nombre } = useAuth();

  return (
    <div className="layout-app">
      <header className="barra">
        <div className="contenedor barra-interior">
          <Logo a="/panel" />
          <nav className="barra-nav" aria-label="Principal">
            <NavLink to="/panel" end className="barra-enlace">
              <LayoutGrid size={18} /> <span>Mis intercambios</span>
            </NavLink>
          </nav>
          <NavLink to="/perfil" className="barra-perfil" aria-label="Mi perfil" title="Mi perfil">
            <span className="avatar avatar-usuario">{(nombre || '?').charAt(0).toUpperCase()}</span>
            <span className="ocultar-movil">{nombre ? nombre.split(' ')[0] : 'Mi perfil'}</span>
          </NavLink>
        </div>
      </header>
      <main className="principal">
        <Outlet />
      </main>
      <footer className="pie">
        <div className="contenedor">Hecho con cariño para estas fiestas · Intercambios Navideños</div>
      </footer>
    </div>
  );
}
