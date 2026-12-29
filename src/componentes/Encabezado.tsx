import type { ReactNode } from 'react';
import type { Usuario } from '../dominio/tipos';
import { nombreRol } from '../dominio/validar';
import { salir } from '../sesion';

export function Encabezado({ yo, children }: { yo: Usuario; children?: ReactNode }) {
  return (
    <header className="encabezado">
      <div className="marca">
        <strong>Soporte de tiendas</strong>
        <span className="suave">{yo.nombre} · {nombreRol(yo.rol)}</span>
      </div>
      {children}
      <button className="salir" onClick={salir}>Salir</button>
    </header>
  );
}
