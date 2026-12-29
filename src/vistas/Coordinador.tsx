import { useMemo, useState } from 'react';
import type { Usuario } from '../dominio/tipos';
import { useLugares, useMisAvisos, useTicketsAbiertos, useUsuarios } from '../datos/usarDatos';
import { abiertosPorTienda } from '../dominio/estados';
import { Mapa, type Zona } from '../componentes/Mapa';
import { PanelTienda } from './PanelTienda';
import { PanelTecnico } from './PanelTecnico';
import { Tickets } from './Tickets';
import { AdminUsuarios } from './AdminUsuarios';
import { AdminTiendas } from './AdminTiendas';
import { Registro } from './Registro';
import { Encabezado } from '../componentes/Encabezado';
import { Instalar } from './Instalar';
import { useAlertas } from '../datos/usarAlertas';

type Seccion = 'mapa' | 'tickets' | 'mias' | 'usuarios' | 'tiendas' | 'registro' | 'instalar';

export function Coordinador({ yo }: { yo: Usuario }) {
  const [seccion, setSeccion] = useState<Seccion>('mapa');
  const { tiendas, lugares, baseGuardada, cargando } = useLugares();
  const usuarios = useUsuarios();
  const tickets = useTicketsAbiertos();
  const misAvisos = useMisAvisos(yo.uid);
  useAlertas(yo, misAvisos);
  const [sel, setSel] = useState<string | null>(null);
  const [orden, setOrden] = useState<{ zona?: Zona; tienda?: string; n: number }>({ zona: 'sps', n: 0 });
  const activas = useMemo(() => (tiendas ?? []).filter((t) => t.activa), [tiendas]);
  const abiertos = useMemo(() => abiertosPorTienda(tickets), [tickets]);
  const ciudades = useMemo(() => [...new Set(activas.map((t) => t.ciudad))], [activas]);
  const tienda = sel ? lugares.tiendas.get(sel) ?? null : null;
  const misPendientes = tickets.filter((t) => t.asignaciones[yo.uid] && t.asignaciones[yo.uid].estado !== 'Terminó').length;
  const sinAsignar = tickets.filter((t) => !t.tecnicos.length).length;

  const secciones: [Seccion, string][] = [
    ['mapa', 'Mapa'],
    ['tickets', `Tickets${tickets.length ? ` (${tickets.length})` : ''}`],
    ['mias', `Mis visitas${misPendientes ? ` (${misPendientes})` : ''}`],
    ['usuarios', 'Personal'], ['tiendas', 'Tiendas'], ['registro', 'Registro de cambios'], ['instalar', 'Instalar y alertas'],
  ];
  const irATienda = (c: string) => { setSel(c); setSeccion('mapa'); setOrden((o) => ({ tienda: c, n: o.n + 1 })); };

  return (
    <div className="envoltura">
      <Encabezado yo={yo}>
        <nav className="pestanas" aria-label="Secciones">
          {secciones.map(([id, txt]) => (
            <button key={id} aria-current={seccion === id ? 'page' : undefined} onClick={() => setSeccion(id)}>
              {txt}{id === 'mias' && misAvisos.length > 0 && <span className="punto" aria-label="aviso nuevo" />}
            </button>
          ))}
        </nav>
      </Encabezado>

      {misAvisos.length > 0 && seccion !== 'mias' && (
        <button className="aviso-barra" onClick={() => setSeccion('mias')}>
          <b>{misAvisos[0].titulo}</b> {misAvisos[0].texto} <u>Ver</u>
        </button>
      )}

      {seccion === 'mapa' && (
        cargando ? <p role="status">Cargando tiendas…</p> : (
          <div className="rejilla-mapa">
            <section>
              <div className="barra">
                <button aria-pressed={orden.zona === 'sps'} onClick={() => setOrden((o) => ({ zona: 'sps', n: o.n + 1 }))}>San Pedro Sula</button>
                <button aria-pressed={orden.zona === 'valle'} onClick={() => setOrden((o) => ({ zona: 'valle', n: o.n + 1 }))}>Valle de Sula</button>
                <select aria-label="Buscar tienda" value={sel ?? ''} onChange={(e) => { if (e.target.value) irATienda(e.target.value); }}>
                  <option value="">Buscar tienda…</option>
                  {ciudades.map((c) => (
                    <optgroup key={c} label={c}>
                      {activas.filter((t) => t.ciudad === c).map((t) => (
                        <option key={t.codigo} value={t.codigo}>{t.codigo} {t.nombre}{abiertos.get(t.codigo) ? ` (${abiertos.get(t.codigo)})` : ''}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
              <Mapa tiendas={activas} base={lugares.base} tecnicos={usuarios} seleccion={sel} abiertos={abiertos}
                onElegir={setSel} orden={orden} />
              <p className="suave nota-mapa">
                Rojo: tiene tickets abiertos, con la cantidad. Verde: sin tickets. Los círculos con iniciales son los técnicos, en la tienda que marcaron o a medio camino.
                {sinAsignar > 0 && <> <b>{sinAsignar === 1 ? 'Hay 1 ticket sin técnico.' : `Hay ${sinAsignar} tickets sin técnico.`}</b></>}
              </p>
            </section>
            <aside className="panel" aria-live="polite">
              {tienda ? <PanelTienda key={tienda.codigo} tienda={tienda} usuarios={usuarios} lugares={lugares} tickets={tickets} /> : (
                <div><h2>Elegí una tienda</h2><p className="suave">Tocá una tienda en el mapa o buscala arriba para ver sus tickets y mandar técnicos.</p></div>
              )}
            </aside>
          </div>
        )
      )}
      {seccion === 'tickets' && <Tickets tickets={tickets} tiendas={tiendas ?? []} usuarios={usuarios} onVerEnMapa={irATienda} />}
      {seccion === 'mias' && <main className="contenido telefono"><h1>Mis visitas</h1><PanelTecnico yo={yo} /></main>}
      {seccion === 'usuarios' && <AdminUsuarios yo={yo} usuarios={usuarios} lugares={lugares} />}
      {seccion === 'tiendas' && <AdminTiendas tiendas={tiendas ?? []} base={baseGuardada} />}
      {seccion === 'registro' && <Registro />}
      {seccion === 'instalar' && <Instalar yo={yo} />}
    </div>
  );
}
