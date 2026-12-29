import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { Base, Tienda, Usuario } from '../dominio/tipos';
import { BASE_ID } from '../dominio/tipos';
import { separar, seMovio, type Caja } from '../dominio/separar';

const env = import.meta.env;
const URL_MAPA = env.VITE_MAPA_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const CREDITO = env.VITE_MAPA_CREDITO ||
  '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">Colaboradores de OpenStreetMap</a>';
const ZOOM_MAX = Number(env.VITE_MAPA_ZOOM_MAX) || 19;

/** Debajo de este acercamiento, las tiendas de San Pedro Sula se juntan en un solo círculo. */
const ZOOM_JUNTAR = 12;
const CIUDAD_CENTRO = 'San Pedro Sula';

export type Zona = 'sps' | 'valle';

interface Props {
  tiendas: Tienda[];
  base: Base;
  tecnicos: Usuario[];
  seleccion: string | null;
  abiertos: Map<string, number>;
  onElegir: (codigo: string) => void;
  /** Cambia este número para pedirle al mapa que vaya a una zona o a la tienda elegida. */
  orden: { zona?: Zona; tienda?: string; n: number };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function limites(tiendas: Tienda[], base: Base, zona: Zona): L.LatLngBounds {
  const pts = (zona === 'sps' ? tiendas.filter((t) => t.ciudad === CIUDAD_CENTRO) : tiendas).map((t) => L.latLng(t.lat, t.lng));
  pts.push(L.latLng(base.lat, base.lng));
  return L.latLngBounds(pts);
}

export function Mapa({ tiendas, base, tecnicos, seleccion, abiertos, onElegir, orden }: Props) {
  const div = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const capa = useRef<L.LayerGroup | null>(null);
  const props = useRef({ tiendas, base, tecnicos, seleccion, abiertos, onElegir });
  props.current = { tiendas, base, tecnicos, seleccion, abiertos, onElegir };

  // Crear el mapa una sola vez.
  useEffect(() => {
    const m = L.map(div.current!, { zoomControl: false, minZoom: 9, maxZoom: ZOOM_MAX, zoomSnap: 0.25 });
    L.control.zoom({ position: 'topright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(m);
    m.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
    L.tileLayer(URL_MAPA, { attribution: CREDITO, maxZoom: ZOOM_MAX }).addTo(m);
    m.fitBounds(limites(props.current.tiendas, props.current.base, 'sps'), { padding: [30, 30] });
    capa.current = L.layerGroup().addTo(m);
    mapa.current = m;
    m.on('zoomend moveend', dibujar);
    const r = new ResizeObserver(() => m.invalidateSize());
    r.observe(div.current!);
    return () => { r.disconnect(); m.remove(); mapa.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Volver a dibujar cuando cambian los datos.
  useEffect(() => { dibujar(); });

  // Órdenes de movimiento (botones de zona y buscador).
  useEffect(() => {
    const m = mapa.current;
    if (!m || !orden.n) return;
    if (orden.zona) m.flyToBounds(limites(tiendas, base, orden.zona), { padding: [30, 30], duration: 0.5 });
    else if (orden.tienda) {
      const t = tiendas.find((x) => x.codigo === orden.tienda);
      if (t) m.flyTo([t.lat, t.lng], Math.max(m.getZoom(), 14), { duration: 0.5 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orden.n]);

  function dibujar() {
    const m = mapa.current, g = capa.current;
    if (!m || !g) return;
    const { tiendas, base, tecnicos, seleccion, abiertos, onElegir } = props.current;
    g.clearLayers();

    const juntar = m.getZoom() < ZOOM_JUNTAR;
    const delCentro = tiendas.filter((t) => t.ciudad === CIUDAD_CENTRO);
    const visibles = juntar ? tiendas.filter((t) => t.ciudad !== CIUDAD_CENTRO) : tiendas;
    const pl = (lat: number, lng: number) => m.latLngToLayerPoint([lat, lng]);

    const cajas: Caja[] = visibles.map((t) => {
      const p = pl(t.lat, t.lng);
      return { id: t.codigo, x: p.x, y: p.y, w: t.codigo === seleccion ? 140 : 58, h: t.codigo === seleccion ? 54 : 36 };
    });
    let centro: L.LatLng | null = null;
    if (juntar && delCentro.length) {
      centro = L.latLngBounds(delCentro.map((t) => L.latLng(t.lat, t.lng))).getCenter();
      const p = m.latLngToLayerPoint(centro);
      cajas.push({ id: '@centro', x: p.x, y: p.y, w: 72, h: 72, fijo: true });
    } else {
      const p = pl(base.lat, base.lng);
      cajas.push({ id: BASE_ID, x: p.x, y: p.y, w: 58, h: 34 });
    }
    const ubicadas = new Map(separar(cajas).map((u) => [u.id, u]));
    const ll = (x: number, y: number) => m.layerPointToLatLng([x, y]);

    // Líneas que unen un punto movido con su lugar exacto.
    for (const u of ubicadas.values()) {
      if (u.fijo || !seMovio(u)) continue;
      L.polyline([ll(u.x0, u.y0), ll(u.x, u.y)], { color: '#14201a', weight: 2, interactive: false }).addTo(g);
      L.circleMarker(ll(u.x0, u.y0), { radius: 4, color: '#fff', weight: 1.5, fillColor: '#14201a', fillOpacity: 1, interactive: false }).addTo(g);
    }

    for (const t of visibles) {
      const u = ubicadas.get(t.codigo)!;
      const n = abiertos.get(t.codigo) ?? 0;
      const sel = t.codigo === seleccion;
      const html = `<span class="pin${n ? ' mal' : ''}${sel ? ' sel' : ''}"><i>${esc(t.codigo)}${n ? `<em>${n}</em>` : ''}</i>${sel ? `<span>${esc(t.nombre)}</span>` : ''}</span>`;
      L.marker(ll(u.x, u.y), {
        icon: L.divIcon({ html, className: 'icono-pin', iconSize: [0, 0] }),
        title: `${t.codigo} ${t.nombre}, ${n ? `${n} ${n === 1 ? 'ticket abierto' : 'tickets abiertos'}` : 'sin tickets'}`,
        keyboard: true, riseOnHover: true, zIndexOffset: sel ? 1000 : 0,
      }).on('click', () => onElegir(t.codigo)).addTo(g);
    }

    if (centro) {
      const u = ubicadas.get('@centro')!;
      const n = delCentro.reduce((s, t) => s + (abiertos.get(t.codigo) ?? 0), 0);
      L.marker(ll(u.x, u.y), {
        icon: L.divIcon({ html: `<span class="pin gran${n ? ' mal' : ''}"><i>${n || '✓'}</i><span>${CIUDAD_CENTRO}</span></span>`, className: 'icono-pin', iconSize: [0, 0] }),
        title: `${CIUDAD_CENTRO}: ${n} tickets abiertos. Tocá para acercar`, keyboard: true,
      }).on('click', () => m.flyToBounds(limites(tiendas, base, 'sps'), { padding: [30, 30], duration: 0.5 })).addTo(g);
    } else {
      const u = ubicadas.get(BASE_ID)!;
      L.marker(ll(u.x, u.y), {
        icon: L.divIcon({ html: '<span class="pin base"><i>Base</i></span>', className: 'icono-pin', iconSize: [0, 0] }),
        title: `Base: ${base.nombre}`, keyboard: false, interactive: false,
      }).addTo(g);
    }

    // Técnicos: en la tienda que marcaron, o a medio camino si van para otra.
    const puntoDe = (id: string): { x: number; y: number; arriba: number } => {
      const t = tiendas.find((x) => x.codigo === id);
      if (juntar && (id === BASE_ID || t?.ciudad === CIUDAD_CENTRO)) { const u = ubicadas.get('@centro')!; return { x: u.x, y: u.y, arriba: -50 }; }
      const u = ubicadas.get(id) ?? ubicadas.get(BASE_ID);
      if (!u) { const p = pl(base.lat, base.lng); return { x: p.x, y: p.y, arriba: -30 }; }
      return { x: u.x, y: u.y, arriba: id === BASE_ID ? 30 : -32 };
    };
    const lugares = tecnicos.filter((u) => u.activo).map((u) => {
      const a = puntoDe(u.ubicacion.en);
      if (!u.ubicacion.hacia) return { u, x: a.x, y: a.y + a.arriba, dir: Math.sign(a.arriba) };
      const b = puntoDe(u.ubicacion.hacia);
      return { u, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, dir: 1 };
    });
    // Para que ningún círculo quede cortado en el borde del mapa.
    const tam = m.getSize(), origen = m.containerPointToLayerPoint([0, 0]);
    for (const p of lugares) {
      // Varios en el mismo lugar: filas de hasta 4, alejándose del pin para no taparlo.
      const mismos = lugares.filter((q) => Math.abs(q.x - p.x) < 1 && Math.abs(q.y - p.y) < 1);
      const i = mismos.indexOf(p), fila = Math.floor(i / 4);
      const enFila = Math.min(4, mismos.length - fila * 4);
      const ancho = enFila * 30;
      const centroX = Math.min(Math.max(p.x, origen.x + ancho / 2 + 2), origen.x + tam.x - ancho / 2 - 2);
      const x = centroX + ((i % 4) - (enFila - 1) / 2) * 30;
      const y = p.y + fila * 30 * p.dir;
      L.marker(ll(x, y), {
        icon: L.divIcon({ html: `<span class="tec">${esc(p.u.iniciales)}</span>`, className: 'icono-pin', iconSize: [0, 0] }),
        interactive: false, keyboard: false, zIndexOffset: 2000,
      }).addTo(g);
    }
  }

  return <div ref={div} className="mapa" role="region" aria-label="Mapa de tiendas" />;
}
