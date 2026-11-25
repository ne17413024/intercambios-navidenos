import { createContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase/config.js';
import { obtenerPerfil } from '../services/auth.js';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [cargando, setCargando] = useState(true);

  useEffect(
    () =>
      onAuthStateChanged(auth, async (u) => {
        setUsuario(u);
        if (u && !u.isAnonymous) {
          try {
            setPerfil(await obtenerPerfil(u.uid));
          } catch {
            setPerfil(null);
          }
        } else {
          setPerfil(null);
        }
        setCargando(false);
      }),
    [],
  );

  const registrado = Boolean(usuario && !usuario.isAnonymous);
  const nombre = perfil?.nombre || usuario?.displayName || '';

  return (
    <AuthContext.Provider value={{ usuario, perfil, nombre, registrado, cargando, setPerfil }}>
      {children}
    </AuthContext.Provider>
  );
}
