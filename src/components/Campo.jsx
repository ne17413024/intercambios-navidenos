import { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export default function Campo({ etiqueta, error, ayuda, icono: Icono, tipo = 'text', multilinea, ...props }) {
  const id = useId();
  const [ver, setVer] = useState(false);
  const esPassword = tipo === 'password';
  const comunes = {
    id,
    className: 'entrada',
    'aria-invalid': error ? 'true' : undefined,
    'aria-describedby': error || ayuda ? `${id}-desc` : undefined,
    ...props,
  };
  const control = multilinea ? (
    <textarea {...comunes} />
  ) : (
    <input {...comunes} type={esPassword && ver ? 'text' : tipo} />
  );

  return (
    <div className="campo">
      {etiqueta && <label htmlFor={id}>{etiqueta}</label>}
      {Icono || esPassword ? (
        <div className="entrada-con-icono">
          {Icono && <Icono aria-hidden />}
          {control}
          {esPassword && (
            <button
              type="button"
              className="btn btn-fantasma btn-icono btn-ver"
              onClick={() => setVer((v) => !v)}
              aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            >
              {ver ? <EyeOff /> : <Eye />}
            </button>
          )}
        </div>
      ) : (
        control
      )}
      {(error || ayuda) && (
        <span id={`${id}-desc`} className={error ? 'error-campo' : 'ayuda'}>
          {error || ayuda}
        </span>
      )}
    </div>
  );
}
