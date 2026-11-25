export function IlustracionArbol() {
  return (
    <svg viewBox="0 0 220 180" width="220" height="180" aria-hidden className="ilustracion">
      <ellipse cx="110" cy="166" rx="78" ry="9" fill="#e4eee7" />
      <path d="M110 22 62 86h20l-30 38h24l-28 34h124l-28-34h24l-30-38h20z" fill="#1f5e48" />
      <path d="M110 22 86 54h48z" fill="#2c7559" />
      <rect x="100" y="158" width="20" height="10" rx="2" fill="#7a5233" />
      <path d="m110 8 4.2 8.6 9.4 1.4-6.8 6.6 1.6 9.4-8.4-4.4-8.4 4.4 1.6-9.4-6.8-6.6 9.4-1.4z" fill="#d8b45a" />
      <circle cx="92" cy="80" r="5" fill="#c8303a" />
      <circle cx="128" cy="96" r="5" fill="#d8b45a" />
      <circle cx="86" cy="122" r="5" fill="#d8b45a" />
      <circle cx="124" cy="132" r="5" fill="#c8303a" />
      <circle cx="140" cy="146" r="4" fill="#fffdf8" />
      <circle cx="104" cy="104" r="4" fill="#fffdf8" />
      <rect x="146" y="138" width="30" height="24" rx="3" fill="#b3262e" />
      <rect x="158" y="138" width="6" height="24" fill="#d8b45a" />
      <rect x="40" y="144" width="24" height="18" rx="3" fill="#d8b45a" />
      <rect x="49" y="144" width="6" height="18" fill="#b3262e" />
    </svg>
  );
}

export default function EstadoVacio({ titulo, children, accion }) {
  return (
    <div className="estado-vacio aparecer">
      <IlustracionArbol />
      <h3>{titulo}</h3>
      <p className="texto-suave">{children}</p>
      {accion}
    </div>
  );
}
