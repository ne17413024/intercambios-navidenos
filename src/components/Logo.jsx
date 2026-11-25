import { Link } from 'react-router-dom';

export function IconoRegalo({ tamano = 36 }) {
  return (
    <svg width={tamano} height={tamano} viewBox="0 0 64 64" aria-hidden>
      <rect width="64" height="64" rx="18" fill="#123a2b" />
      <rect x="15" y="29" width="34" height="22" rx="3" fill="#b3262e" />
      <rect x="12" y="21" width="40" height="10" rx="3" fill="#c8303a" />
      <rect x="29" y="21" width="6" height="30" fill="#d8b45a" />
      <path
        d="M32 21c-4-8-13-8-12-2 1 4 8 3 12 2zm0 0c4-8 13-8 12-2-1 4-8 3-12 2z"
        fill="none"
        stroke="#d8b45a"
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Logo({ claro = false, a = '/' }) {
  return (
    <Link to={a} className={`logo ${claro ? 'logo-claro' : ''}`} aria-label="Intercambios Navideños, inicio">
      <IconoRegalo />
      <span>
        Intercambios <em>Navideños</em>
      </span>
    </Link>
  );
}
