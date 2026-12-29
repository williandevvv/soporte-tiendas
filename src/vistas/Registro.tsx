import { useEffect, useState } from 'react';
import { escucharAuditoria, type Registro as R } from '../datos/repositorio';
import { fechaHora } from '../dominio/hora';

export function Registro() {
  const [r, setR] = useState<R[] | null>(null);
  useEffect(() => escucharAuditoria(setR), []);
  return (
    <main className="contenido">
      <h1>Registro de cambios</h1>
      <p className="suave">Los últimos 100 cambios: quién, qué y cuándo. No se pueden editar ni borrar.</p>
      {!r ? <p role="status">Cargando…</p> : (
        <table className="tabla">
          <thead><tr><th>Cuándo</th><th>Quién</th><th>Qué hizo</th><th>Sobre</th></tr></thead>
          <tbody>
            {r.map((x) => (
              <tr key={x.id}><td>{x.fecha ? fechaHora(x.fecha) : '…'}</td><td>{x.actorNombre}</td><td>{x.accion}</td><td>{x.sobre}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
