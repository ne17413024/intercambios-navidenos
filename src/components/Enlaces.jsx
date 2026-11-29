import { useId, useState } from 'react';
import { ExternalLink, Link2, Plus, Trash2, StickyNote } from 'lucide-react';
import { MAX_ENLACES, MAX_NOTA, MAX_URL, errorEnlace, normalizarUrl, sitioDe } from '../utils/enlaces.js';

/** Lista de enlaces de productos, solo lectura. Abre en otra pestaña sin enviar referer. */
export function ListaEnlaces({ enlaces, vacio = null }) {
  if (!enlaces?.length) return vacio;
  return (
    <ul className="lista-enlaces">
      {enlaces.map((e, i) => (
        <li key={`${i}-${e.url}`}>
          <a href={e.url} target="_blank" rel="noopener noreferrer nofollow ugc" className="enlace-producto">
            <span className="enlace-producto-icono" aria-hidden>
              <Link2 />
            </span>
            <span className="enlace-producto-texto">
              <strong>{e.nota || sitioDe(e.url)}</strong>
              {e.nota && <span className="texto-suave">{sitioDe(e.url)}</span>}
            </span>
            <ExternalLink className="enlace-producto-salida" aria-label="(se abre en otra pestaña)" />
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * Editor de enlaces: agregar (URL + nota opcional) y quitar.
 * lista: [{ url, nota }]  ·  onChange(nuevaLista)
 */
export function EditorEnlaces({ lista, onChange, deshabilitado = false, placeholderNota = 'Ej. Talla M, color azul' }) {
  const id = useId();
  const [url, setUrl] = useState('');
  const [nota, setNota] = useState('');
  const [error, setError] = useState(null);
  const lleno = lista.length >= MAX_ENLACES;

  const agregar = () => {
    const err = errorEnlace({ url, nota });
    if (err) {
      setError(err);
      return;
    }
    const limpia = normalizarUrl(url);
    if (lista.some((e) => e.url === limpia)) {
      setError('Ese enlace ya está en la lista.');
      return;
    }
    onChange([...lista, { url: limpia, nota: nota.trim().replace(/\s+/g, ' ') }]);
    setUrl('');
    setNota('');
    setError(null);
  };

  const alPresionar = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      agregar();
    }
  };

  return (
    <div className="editor-enlaces">
      {lista.length > 0 && (
        <ul className="lista-enlaces">
          {lista.map((e, i) => (
            <li key={`${i}-${e.url}`} className="enlace-editable">
              <a href={e.url} target="_blank" rel="noopener noreferrer nofollow ugc" className="enlace-producto">
                <span className="enlace-producto-icono" aria-hidden>
                  <Link2 />
                </span>
                <span className="enlace-producto-texto">
                  <strong>{e.nota || sitioDe(e.url)}</strong>
                  {e.nota && <span className="texto-suave">{sitioDe(e.url)}</span>}
                </span>
              </a>
              <button
                type="button"
                className="btn btn-fantasma btn-icono quitar"
                onClick={() => onChange(lista.filter((_, j) => j !== i))}
                disabled={deshabilitado}
                aria-label={`Quitar ${e.nota || sitioDe(e.url)}`}
              >
                <Trash2 />
              </button>
            </li>
          ))}
        </ul>
      )}

      {lleno ? (
        <p className="ayuda">Llegaste al máximo de {MAX_ENLACES} enlaces.</p>
      ) : (
        <div className="agregar-enlace">
          <div className="campo">
            <label htmlFor={`${id}-url`} className="sr-only">
              Enlace del producto
            </label>
            <div className="entrada-con-icono">
              <Link2 aria-hidden />
              <input
                id={`${id}-url`}
                className="entrada"
                type="url"
                inputMode="url"
                autoComplete="off"
                placeholder="Pega el enlace del producto"
                value={url}
                maxLength={MAX_URL}
                disabled={deshabilitado}
                aria-invalid={error ? 'true' : undefined}
                onChange={(e) => {
                  setUrl(e.target.value);
                  setError(null);
                }}
                onKeyDown={alPresionar}
              />
            </div>
          </div>
          <div className="campo">
            <label htmlFor={`${id}-nota`} className="sr-only">
              Nota (opcional)
            </label>
            <div className="entrada-con-icono">
              <StickyNote aria-hidden />
              <input
                id={`${id}-nota`}
                className="entrada"
                placeholder={`${placeholderNota} (opcional)`}
                value={nota}
                maxLength={MAX_NOTA}
                disabled={deshabilitado}
                onChange={(e) => {
                  setNota(e.target.value);
                  setError(null);
                }}
                onKeyDown={alPresionar}
              />
            </div>
          </div>
          <button type="button" className="btn btn-primario" onClick={agregar} disabled={deshabilitado || !url.trim()}>
            <Plus /> Agregar
          </button>
          {error && <span className="error-campo">{error}</span>}
        </div>
      )}
    </div>
  );
}
