import { ESTADOS, type EstadoTecnico, type Ticket } from './tipos';

const orden = (e: EstadoTecnico) => ESTADOS.indexOf(e);

/**
 * Cambios de estado permitidos para un técnico en un ticket (lo mismo revisa firestore.rules):
 * - siempre hacia adelante: Avisado → Visto → En camino → Llegó → Terminó;
 * - "Terminó" solo después de "Llegó", y ya no cambia;
 * - puede volver a "Visto" si se fue a otra tienda.
 */
export function puedePasar(de: EstadoTecnico, a: EstadoTecnico): boolean {
  if (de === 'Terminó' || de === a) return false;
  if (a === 'Visto') return true;
  if (a === 'Terminó') return de === 'Llegó';
  return orden(a) > orden(de);
}

/** Tickets abiertos donde el técnico todavía tiene trabajo. */
export const pendientesDe = (tickets: Ticket[], uid: string) =>
  tickets.filter((t) => t.estado === 'abierto' && t.asignaciones[uid] && t.asignaciones[uid].estado !== 'Terminó');

/** Cuántos tickets lleva cada técnico (abiertos y sin terminar). */
export function cargaPorTecnico(tickets: Ticket[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of tickets) {
    if (t.estado !== 'abierto') continue;
    for (const [uid, a] of Object.entries(t.asignaciones)) if (a.estado !== 'Terminó') m.set(uid, (m.get(uid) ?? 0) + 1);
  }
  return m;
}

/** Tickets abiertos por tienda (para el rojo con la cantidad). */
export function abiertosPorTienda(tickets: Ticket[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of tickets) if (t.estado === 'abierto') m.set(t.tienda, (m.get(t.tienda) ?? 0) + 1);
  return m;
}
