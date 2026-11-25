import { useContext } from 'react';
import { AuthContext } from '../context/AuthContext.jsx';
import { ToastContext } from '../context/ToastContext.jsx';

export const useAuth = () => useContext(AuthContext);
export const useToast = () => useContext(ToastContext);
