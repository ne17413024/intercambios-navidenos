import { useState } from 'react';
import { Copy, Check, MessageCircle } from 'lucide-react';
import { useToast } from '../hooks/useAuth.js';
import { enlaceWhatsApp } from '../utils/formato.js';

export async function copiarTexto(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = texto;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

export function BotonCopiar({ texto, etiqueta = 'Copiar enlace', chico = false, soloIcono = false }) {
  const toast = useToast();
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    if (await copiarTexto(texto)) {
      setCopiado(true);
      toast.exito('Enlace copiado al portapapeles');
      setTimeout(() => setCopiado(false), 2000);
    } else {
      toast.error('No se pudo copiar. Selecciona el enlace y cópialo manualmente.');
    }
  };
  return (
    <button
      type="button"
      className={`btn btn-secundario ${chico ? 'btn-chico' : ''} ${soloIcono ? 'btn-icono' : ''}`}
      onClick={copiar}
      aria-label={soloIcono ? etiqueta : undefined}
      title={soloIcono ? etiqueta : undefined}
    >
      {copiado ? <Check /> : <Copy />}
      {!soloIcono && (copiado ? 'Copiado' : etiqueta)}
    </button>
  );
}

export function BotonWhatsApp({ mensaje, etiqueta = 'WhatsApp', chico = false, soloIcono = false }) {
  return (
    <a
      className={`btn btn-whatsapp ${chico ? 'btn-chico' : ''} ${soloIcono ? 'btn-icono' : ''}`}
      href={enlaceWhatsApp(mensaje)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={soloIcono ? `Compartir por WhatsApp` : undefined}
      title={soloIcono ? 'Compartir por WhatsApp' : undefined}
    >
      <MessageCircle />
      {!soloIcono && etiqueta}
    </a>
  );
}
