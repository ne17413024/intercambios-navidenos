import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import CargandoPagina from './Cargando.jsx';
import AceptarTerminos from '../pages/AceptarTerminos.jsx';
import { aceptoTerminos } from '../services/auth.js';

export default function RutaPrivada({ children }) {
  const { registrado, cargando, perfil } = useAuth();
  const location = useLocation();
  if (cargando) return <CargandoPagina />;
  if (!registrado) return <Navigate to="/iniciar-sesion" replace state={{ desde: location.pathname }} />;
  if (!aceptoTerminos(perfil)) return <AceptarTerminos />;
  return children;
}

export function RutaInvitado({ children }) {
  const { registrado, cargando } = useAuth();
  const location = useLocation();
  if (cargando) return <CargandoPagina />;
  if (registrado) {
    const desde = location.state?.desde;
    const destino = typeof desde === 'string' && desde.startsWith('/') && !desde.startsWith('//') ? desde : '/panel';
    return <Navigate to={destino} replace />;
  }
  return children;
}
