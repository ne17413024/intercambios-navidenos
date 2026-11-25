import { useMemo } from 'react';

/** Nieve discreta y ligera (solo CSS). Se oculta con "reducir movimiento". */
export default function Nieve({ cantidad = 36, opacidad = 0.75 }) {
  const copos = useMemo(
    () =>
      Array.from({ length: cantidad }, (_, i) => {
        const tam = 2 + Math.random() * 4;
        return {
          id: i,
          style: {
            left: `${Math.random() * 100}%`,
            width: tam,
            height: tam,
            opacity: (0.35 + Math.random() * 0.6) * opacidad,
            animationDuration: `${9 + Math.random() * 12}s`,
            animationDelay: `${-Math.random() * 20}s`,
            '--deriva': `${-30 + Math.random() * 60}px`,
            filter: tam > 4.5 ? 'blur(0.6px)' : 'none',
          },
        };
      }),
    [cantidad, opacidad],
  );
  return (
    <div className="nieve" aria-hidden>
      {copos.map((c) => (
        <span key={c.id} className="copo" style={c.style} />
      ))}
    </div>
  );
}
