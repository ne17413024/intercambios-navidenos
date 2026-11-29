import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import RutaPrivada, { RutaInvitado } from './components/RutaPrivada.jsx';
import LayoutApp from './layouts/LayoutApp.jsx';
import LayoutParticipante from './layouts/LayoutParticipante.jsx';
import Landing from './pages/Landing.jsx';
import Registro from './pages/Registro.jsx';
import IniciarSesion from './pages/IniciarSesion.jsx';
import Recuperar from './pages/Recuperar.jsx';
import Panel from './pages/Panel.jsx';
import CrearIntercambio from './pages/CrearIntercambio.jsx';
import DetalleIntercambio from './pages/DetalleIntercambio.jsx';
import EditarIntercambio from './pages/EditarIntercambio.jsx';
import Participar from './pages/Participar.jsx';
import Resultado from './pages/Resultado.jsx';
import Perfil from './pages/Perfil.jsx';
import Privacidad from './pages/Privacidad.jsx';
import Terminos from './pages/Terminos.jsx';
import { configuracionCompleta } from './firebase/config.js';

function NoEncontrado() {
  return (
    <LayoutParticipante>
      <div className="tarjeta-participante aparecer">
        <h1>Página no encontrada</h1>
        <p className="texto-suave">Parece que este camino se perdió entre la nieve.</p>
        <Link to="/" className="btn btn-primario">
          Volver al inicio
        </Link>
      </div>
    </LayoutParticipante>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        {!configuracionCompleta && (
          <div className="banda-config">
            Falta configurar Firebase: copia <code>.env.example</code> a <code>.env</code> y completa los valores.
          </div>
        )}
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/registro" element={<RutaInvitado><Registro /></RutaInvitado>} />
            <Route path="/iniciar-sesion" element={<RutaInvitado><IniciarSesion /></RutaInvitado>} />
            <Route path="/recuperar" element={<RutaInvitado><Recuperar /></RutaInvitado>} />

            <Route element={<RutaPrivada><LayoutApp /></RutaPrivada>}>
              <Route path="/panel" element={<Panel />} />
              <Route path="/intercambios/nuevo" element={<CrearIntercambio />} />
              <Route path="/intercambios/:id" element={<DetalleIntercambio />} />
              <Route path="/intercambios/:id/editar" element={<EditarIntercambio />} />
              <Route path="/perfil" element={<Perfil />} />
            </Route>

            <Route path="/intercambio/:id" element={<Participar />} />
            <Route path="/intercambio/:id/unirse/:pid" element={<Participar />} />
            <Route path="/intercambio/:id/resultado" element={<Resultado />} />
            <Route path="/privacidad" element={<Privacidad />} />
            <Route path="/terminos" element={<Terminos />} />
            <Route path="*" element={<NoEncontrado />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
