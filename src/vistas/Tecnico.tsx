import type { Usuario } from '../dominio/tipos';
import { Encabezado } from '../componentes/Encabezado';
import { PanelTecnico } from './PanelTecnico';

export function Tecnico({ yo }: { yo: Usuario }) {
  return (
    <div className="envoltura telefono">
      <Encabezado yo={yo} />
      <main className="contenido">
        <h1>Hola, {yo.nombre.split(' ')[0]}</h1>
        <PanelTecnico yo={yo} />
      </main>
    </div>
  );
}
