import type { InputHTMLAttributes } from 'react';

export function Campo({ etiqueta, error, ayuda, ...p }: InputHTMLAttributes<HTMLInputElement> & { etiqueta: string; error?: string; ayuda?: string }) {
  const id = `c-${p.name}`;
  return (
    <label htmlFor={id}>
      {etiqueta}
      <input id={id} aria-invalid={!!error} aria-describedby={error ? `${id}-e` : undefined} {...p} />
      {ayuda && !error && <small className="suave">{ayuda}</small>}
      {error && <small className="error" id={`${id}-e`}>{error}</small>}
    </label>
  );
}

export const mensajeError = (e: unknown) => {
  const code = (e as { code?: string }).code;
  if (code === 'permission-denied') return 'No tenés permiso para hacer ese cambio.';
  if (code === 'unavailable') return 'No hay conexión con el servidor. Probá de nuevo.';
  return (e as Error).message || 'No se pudo guardar.';
};
