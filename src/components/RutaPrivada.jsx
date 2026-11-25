import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import CargandoPagina from './Cargando.jsx';

export default function RutaPrivada({ children }) {
  const { registrado, cargando } = useAuth();
  const location = useLocation();
  if (cargando) return <CargandoPagina />;
  if (!registrado) return <Navigate to="/iniciar-sesion" replace state={{ desde: location.pathname }} />;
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
