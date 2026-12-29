import type { Tienda, Usuario } from '../dominio/tipos';
import { ordenarPorCercania, enlaceGoogleMaps, type Lugares } from '../dominio/distancia';

export function PanelTienda({ tienda, usuarios, lugares }: { tienda: Tienda; usuarios: Usuario[]; lugares: Lugares }) {
  const presentes = usuarios.filter((u) => u.activo && !u.ubicacion.hacia && u.ubicacion.en === tienda.codigo);
  const cerca = ordenarPorCercania(usuarios, tienda, lugares);
  const nombres = presentes.map((u) => u.nombre);
  const lista = nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}` : nombres[0];

  return (
    <div>
      <h2>{tienda.codigo} {tienda.nombre}</h2>
      <p className="suave detalle">
        {tienda.ciudad}. {tienda.direccion}.{' '}
        <a href={enlaceGoogleMaps(tienda)} target="_blank" rel="noopener">Ver en Google Maps</a>
        <br />
        {presentes.length ? `${presentes.length > 1 ? 'Ahí están' : 'Ahí está'} ${lista}.` : 'No hay técnicos en la tienda.'}
      </p>

      <div className="bloque">
        <h3>Tickets abiertos</h3>
        <p className="suave">No hay tickets abiertos.</p>
      </div>

      <div className="bloque">
        <h3>Técnicos, del más cercano al más lejano</h3>
        {cerca.length === 0 && <p className="suave">No hay técnicos activos.</p>}
        <ul className="lista-cerca">
          {cerca.map((c) => (
            <li key={c.usuario.uid}>
              <span className="tec-chico" aria-hidden="true">{c.usuario.iniciales}</span>
              <span><b>{c.usuario.nombre}</b><br /><small>{c.texto}. {c.tickets === 1 ? '1 ticket' : `${c.tickets} tickets`}</small></span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
