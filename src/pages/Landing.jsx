import { Link } from 'react-router-dom';
import { Gift, ShieldCheck, Share2, Sparkles, UserPlus, LogIn, Lock, Shuffle, Eye } from 'lucide-react';
import Logo from '../components/Logo.jsx';
import Nieve from '../components/Nieve.jsx';
import { useAuth } from '../hooks/useAuth.js';
import PieLegal from '../components/PieLegal.jsx';

const PASOS = [
  { icono: Sparkles, titulo: 'Crea tu intercambio', texto: 'Ponle nombre, fecha, presupuesto y agrega a los participantes.' },
  { icono: Share2, titulo: 'Comparte las invitaciones', texto: 'Envía a cada persona su invitación por WhatsApp en un toque.' },
  { icono: Shuffle, titulo: 'Sorteo en secreto', texto: 'Un clic y listo: cada quien ve a quién le regala al instante, sin esperar a los demás.' },
  { icono: Gift, titulo: 'Descubre a quién regalas', texto: 'Cada quien ve solo su resultado, con una revelación especial.' },
];

export default function Landing() {
  const { registrado } = useAuth();
  return (
    <div className="landing">
      <section className="hero">
        <Nieve cantidad={60} />
        <div className="hero-luces" aria-hidden />
        <header className="contenedor hero-barra">
          <Logo claro />
          <div className="fila">
            {registrado ? (
              <Link to="/panel" className="btn btn-dorado btn-chico">
                Ir a mi panel
              </Link>
            ) : (
              <Link to="/iniciar-sesion" className="btn btn-fantasma-claro btn-chico">
                Iniciar sesión
              </Link>
            )}
          </div>
        </header>

        <div className="contenedor hero-contenido">
          <div className="hero-texto aparecer">
            <span className="etiqueta-dorada">
              <Sparkles size={15} /> Navidad 2026
            </span>
            <h1>
              Esta Navidad, comparte la <em>emoción</em> de regalar.
            </h1>
            <p>Organiza tu intercambio, invita a tus amigos y descubre a quién te toca sorprender.</p>
            <div className="fila hero-acciones">
              <Link to="/registro" className="btn btn-rojo btn-grande">
                <UserPlus /> Crear cuenta gratis
              </Link>
              <Link to="/iniciar-sesion" className="btn btn-fantasma-claro btn-grande">
                <LogIn /> Iniciar sesión
              </Link>
            </div>
            <p className="hero-nota">
              <Lock size={14} /> Cada resultado se guarda cifrado: cada quien ve solo el suyo, al instante.
            </p>
          </div>

          <div className="hero-tarjeta aparecer" style={{ animationDelay: '120ms' }} aria-hidden>
            <div className="tarjeta-revelacion">
              <div className="tarjeta-revelacion-lazo" />
              <span className="texto-mini">Te toca regalarle a…</span>
              <strong>Abuela Rosa</strong>
              <span className="texto-mini">Presupuesto: $300 – $500</span>
            </div>
            <div className="hero-sobre hero-sobre-1">
              <Gift />
            </div>
            <div className="hero-sobre hero-sobre-2">
              <Eye />
            </div>
          </div>
        </div>
        <svg className="hero-ola" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden>
          <path d="M0 40c240 40 480 40 720 20s480-40 720 0v20H0z" fill="var(--crema)" />
        </svg>
      </section>

      <section className="contenedor seccion-pasos">
        <h2>¿Cómo funciona?</h2>
        <p className="texto-suave subtitulo-centro">Cuatro pasos, sin hojas de papel ni sorteos amañados.</p>
        <div className="rejilla-pasos">
          {PASOS.map(({ icono: Icono, titulo, texto }, i) => (
            <article key={titulo} className="paso aparecer" style={{ animationDelay: `${i * 80}ms` }}>
              <span className="paso-numero">{i + 1}</span>
              <span className="paso-icono">
                <Icono />
              </span>
              <h3>{titulo}</h3>
              <p className="texto-suave">{texto}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="contenedor">
        <div className="banda-privacidad">
          <ShieldCheck className="banda-icono" />
          <div>
            <h2>Privacidad real, no solo escondida</h2>
            <p>
              Cada participante genera su propia llave secreta en su teléfono. Al hacer el sorteo, el resultado de cada
              persona se guarda cifrado con su llave: la app no guarda ni le muestra las parejas a nadie, ni siquiera a
              quien organiza. Tu resultado se descifra únicamente en tu dispositivo.
            </p>
          </div>
        </div>
      </section>

      <section className="contenedor cta-final">
        <h2>¿Listo para organizar tu intercambio?</h2>
        <Link to="/registro" className="btn btn-rojo btn-grande">
          <Gift /> Comenzar ahora
        </Link>
      </section>

      <PieLegal />
    </div>
  );
}
