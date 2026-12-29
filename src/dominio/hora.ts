// Todo se guarda en UTC (así lo hace Firestore) y se muestra en hora de Honduras.
export const ZONA = 'America/Tegucigalpa';

export const hora = (d: Date) =>
  d.toLocaleTimeString('es-HN', { timeZone: ZONA, hour: 'numeric', minute: '2-digit' });

export const fechaHora = (d: Date) =>
  d.toLocaleString('es-HN', { timeZone: ZONA, dateStyle: 'medium', timeStyle: 'short' });

export function duracion(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
