import type { Usuario } from '../dominio/tipos';
import { useLugares } from '../datos/usarDatos';
import { describirUbicacion } from '../dominio/distancia';
import { Encabezado } from '../componentes/Encabezado';

export function Tecnico({ yo }: { yo: Usuario }) {
  const { lugares } = useLugares();
  return (
    <div className="envoltura telefono">
      <Encabezado yo={yo} />
      <main className="contenido">
        <h1>Hola, {yo.nombre.split(' ')[0]}</h1>
        <p className="ubicacion-actual">{describirUbicacion(yo, lugares)}</p>
        <div className="tarjeta">
          <h2>Tus tickets y visitas</h2>
          <p className="suave">No tenés visitas pendientes. Cuando el coordinador te mande a una tienda, te va a aparecer aquí.</p>
        </div>
      </main>
    </div>
  );
}
