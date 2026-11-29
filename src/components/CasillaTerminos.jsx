/** Casilla obligatoria para aceptar los Términos y el Aviso de privacidad. */
export default function CasillaTerminos({ marcada, onChange, error }) {
  return (
    <div className="campo">
      <label className={`casilla-terminos ${error ? 'con-error' : ''}`}>
        <input
          type="checkbox"
          checked={marcada}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? 'error-terminos' : undefined}
        />
        <span>
          He leído y acepto los{' '}
          <a href="/terminos" target="_blank" rel="noopener">
            Términos de uso
          </a>{' '}
          y el{' '}
          <a href="/privacidad" target="_blank" rel="noopener">
            Aviso de privacidad
          </a>
          .
        </span>
      </label>
      {error && (
        <span id="error-terminos" className="error-campo">
          {error}
        </span>
      )}
    </div>
  );
}
