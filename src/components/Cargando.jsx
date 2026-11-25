export function Spinner({ etiqueta }) {
  return (
    <>
      <span className="spinner" aria-hidden />
      {etiqueta && <span className="sr-only">{etiqueta}</span>}
    </>
  );
}

export default function CargandoPagina({ texto = 'Cargando…' }) {
  return (
    <div className="cargando-pagina" role="status">
      <div className="pila" style={{ alignItems: 'center' }}>
        <span className="spinner" style={{ width: 34, height: 34 }} aria-hidden />
        <span className="texto-suave">{texto}</span>
      </div>
    </div>
  );
}
