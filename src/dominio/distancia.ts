import type { Punto, Usuario, Tienda, Base } from './tipos';
import { BASE_ID } from './tipos';

/** Distancia en línea recta (km), fórmula de Haversine. */
export function km(a: Punto, b: Punto): number {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export type Lugares = { base: Base; tiendas: Map<string, Tienda> };

export function puntoDe(id: string, l: Lugares): Punto & { nombre: string } {
  if (id === BASE_ID) return { ...l.base, nombre: 'la base' };
  const t = l.tiendas.get(id);
  return t ? { lat: t.lat, lng: t.lng, nombre: `${t.codigo} ${t.nombre}` } : { ...l.base, nombre: 'la base' };
}

export function describirUbicacion(u: Usuario, l: Lugares): string {
  const { en, hacia } = u.ubicacion;
  if (hacia) return `En camino a ${puntoDe(hacia, l).nombre}`;
  return en === BASE_ID ? 'En la base' : `En ${puntoDe(en, l).nombre}`;
}

export interface Cercania { usuario: Usuario; km: number; aqui: boolean; texto: string; tickets: number }

/**
 * Técnicos del más cercano al más lejano a una tienda. Si va en camino, cuenta desde su destino.
 * Empates: primero el que lleva menos tickets.
 */
export function ordenarPorCercania(
  usuarios: Usuario[], tienda: Tienda, l: Lugares, ticketsDe: (uid: string) => number = () => 0,
): Cercania[] {
  return usuarios
    .filter((u) => u.activo)
    .map((u) => {
      const { en, hacia } = u.ubicacion;
      const aqui = hacia === tienda.codigo || (!hacia && en === tienda.codigo);
      const d = aqui ? 0 : km(puntoDe(hacia ?? en, l), tienda);
      const texto = aqui
        ? (hacia ? 'Ya va para allá' : 'Ya está en la tienda')
        : `${describirUbicacion(u, l)}, ${d < 1 ? 'a menos de 1 km' : `a unos ${Math.round(d)} km`}`;
      return { usuario: u, km: aqui ? -1 : d, aqui, texto, tickets: ticketsDe(u.uid) };
    })
    .sort((a, b) => a.km - b.km || a.tickets - b.tickets || a.usuario.nombre.localeCompare(b.usuario.nombre, 'es'));
}

export const enlaceGoogleMaps = (p: Punto) =>
  `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
