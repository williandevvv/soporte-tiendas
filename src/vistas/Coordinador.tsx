import { useMemo, useState } from 'react';
import type { Usuario } from '../dominio/tipos';
import { useLugares, useUsuarios } from '../datos/usarDatos';
import { Mapa, type Zona } from '../componentes/Mapa';
import { PanelTienda } from './PanelTienda';
import { AdminUsuarios } from './AdminUsuarios';
import { AdminTiendas } from './AdminTiendas';
import { Registro } from './Registro';
import { Encabezado } from '../componentes/Encabezado';

type Seccion = 'mapa' | 'usuarios' | 'tiendas' | 'registro';
const SECCIONES: [Seccion, string][] = [['mapa', 'Mapa'], ['usuarios', 'Personal'], ['tiendas', 'Tiendas'], ['registro', 'Registro de cambios']];

export function Coordinador({ yo }: { yo: Usuario }) {
  const [seccion, setSeccion] = useState<Seccion>('mapa');
  const { tiendas, lugares, baseGuardada, cargando } = useLugares();
  const usuarios = useUsuarios();
  const [sel, setSel] = useState<string | null>(null);
  const [orden, setOrden] = useState<{ zona?: Zona; tienda?: string; n: number }>({ zona: 'sps', n: 0 });
  const activas = useMemo(() => (tiendas ?? []).filter((t) => t.activa), [tiendas]);
  const abiertos = useMemo(() => new Map<string, number>(), []); // tickets: etapa 2
  const ciudades = useMemo(() => [...new Set(activas.map((t) => t.ciudad))], [activas]);
  const tienda = sel ? lugares.tiendas.get(sel) ?? null : null;

  return (
    <div className="envoltura">
      <Encabezado yo={yo}>
        <nav className="pestanas" aria-label="Secciones">
          {SECCIONES.map(([id, txt]) => (
            <button key={id} aria-current={seccion === id ? 'page' : undefined} onClick={() => setSeccion(id)}>{txt}</button>
          ))}
        </nav>
      </Encabezado>

      {seccion === 'mapa' && (
        cargando ? <p role="status">Cargando tiendas…</p> : (
          <div className="rejilla-mapa">
            <section>
              <div className="barra">
                <button aria-pressed={orden.zona === 'sps'} onClick={() => setOrden((o) => ({ zona: 'sps', n: o.n + 1 }))}>San Pedro Sula</button>
                <button aria-pressed={orden.zona === 'valle'} onClick={() => setOrden((o) => ({ zona: 'valle', n: o.n + 1 }))}>Valle de Sula</button>
                <select aria-label="Buscar tienda" value={sel ?? ''} onChange={(e) => {
                  const c = e.target.value; if (!c) return;
                  setSel(c); setOrden((o) => ({ tienda: c, n: o.n + 1 }));
                }}>
                  <option value="">Buscar tienda…</option>
                  {ciudades.map((c) => (
                    <optgroup key={c} label={c}>
                      {activas.filter((t) => t.ciudad === c).map((t) => <option key={t.codigo} value={t.codigo}>{t.codigo} {t.nombre}</option>)}
                    </optgroup>
                  ))}
                </select>
              </div>
              <Mapa tiendas={activas} base={lugares.base} tecnicos={usuarios} seleccion={sel} abiertos={abiertos}
                onElegir={setSel} orden={orden} />
              <p className="suave nota-mapa">Rojo: tiene tickets abiertos, con la cantidad. Verde: sin tickets. Los círculos con iniciales son los técnicos, en la tienda que marcaron.</p>
            </section>
            <aside className="panel" aria-live="polite">
              {tienda ? <PanelTienda tienda={tienda} usuarios={usuarios} lugares={lugares} /> : (
                <div><h2>Elegí una tienda</h2><p className="suave">Tocá una tienda en el mapa o buscala arriba para ver su información y los técnicos más cercanos.</p></div>
              )}
            </aside>
          </div>
        )
      )}
      {seccion === 'usuarios' && <AdminUsuarios yo={yo} usuarios={usuarios} lugares={lugares} />}
      {seccion === 'tiendas' && <AdminTiendas tiendas={tiendas ?? []} base={baseGuardada} />}
      {seccion === 'registro' && <Registro />}
    </div>
  );
}
