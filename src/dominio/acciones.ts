/**
 * Lo que pasa cuando el técnico toca un botón. Es lógica pura: recibe el estado actual y
 * devuelve los cambios a guardar. Los guarda datos/repositorio.ts en una sola operación.
 */
import type { EstadoTecnico, Ticket, Ubicacion, Usuario } from './tipos';
import { BASE_ID } from './tipos';
import { puedePasar, pendientesDe } from './estados';

export type Accion =
  | { tipo: 'voy'; tienda: string }
  | { tipo: 'llegue' }
  | { tipo: 'estoy'; tienda: string }
  | { tipo: 'termine'; ticket: string; nota: string | null; foto: boolean }
  | { tipo: 'base' }
  | { tipo: 'visto' };

export interface CambioTicket { id: string; estado: EstadoTecnico; nota?: string | null; foto?: boolean }

export interface Plan {
  accion: string;
  ubicacion: Ubicacion | null;
  tickets: CambioTicket[];
  visitaNueva: { id: string; tienda: string; motivo: string; tickets: string[]; salida: Date | null; llegada: Date | null } | null;
  visitaLlegada: string | null;   // id de la visita a la que se le marca la llegada
  visitaFin: string | null;       // id de la visita que se cierra
  /** Mensaje para la persona cuando no hay nada que hacer. */
  error?: string;
}

const vacio = (accion: string): Plan => ({ accion, ubicacion: null, tickets: [], visitaNueva: null, visitaLlegada: null, visitaFin: null });

function mover(tks: Ticket[], uid: string, filtro: (t: Ticket) => boolean, a: EstadoTecnico): CambioTicket[] {
  return tks.filter((t) => filtro(t) && puedePasar(t.asignaciones[uid].estado, a)).map((t) => ({ id: t.id, estado: a }));
}

const motivoDe = (tks: Ticket[]) =>
  tks.length ? tks.map((t) => (t.numero ? `#${t.numero} ${t.problema}` : t.problema)).join('; ').slice(0, 300) : 'Visita por su cuenta';

export function planear(acc: Accion, yo: Usuario, tickets: Ticket[], ahora: Date, nuevoId: () => string): Plan {
  const uid = yo.uid, u = yo.ubicacion;
  const mios = pendientesDe(tickets, uid);
  const enTienda = (c: string) => (t: Ticket) => t.tienda === c;
  const fuera = (c: string) => (t: Ticket) => t.tienda !== c;

  switch (acc.tipo) {
    case 'visto': {
      const p = vacio('marcar visto');
      p.tickets = mover(mios, uid, (t) => t.asignaciones[uid].estado === 'Avisado', 'Visto');
      return p;
    }

    case 'voy': {
      const p = vacio('voy en camino');
      if (!u.hacia && u.en === acc.tienda) return { ...p, error: 'Ya estás marcado en esa tienda.' };
      if (u.hacia === acc.tienda) return { ...p, error: 'Ya vas en camino a esa tienda.' };
      const id = nuevoId();
      const alla = mios.filter(enTienda(acc.tienda));
      // Los de esa tienda pasan a "En camino"; si iba o estaba en otra, esos vuelven a "Visto".
      p.tickets = [
        ...mover(mios, uid, enTienda(acc.tienda), 'En camino'),
        ...mover(mios, uid, (t) => fuera(acc.tienda)(t) && ['En camino', 'Llegó'].includes(t.asignaciones[uid].estado), 'Visto'),
      ];
      p.visitaFin = u.visita;
      p.visitaNueva = { id, tienda: acc.tienda, motivo: motivoDe(alla), tickets: alla.map((t) => t.id), salida: ahora, llegada: null };
      p.ubicacion = { en: u.en, hacia: acc.tienda, desde: ahora, visita: id };
      return p;
    }

    case 'llegue': {
      const p = vacio('llegué');
      if (!u.hacia) return { ...p, error: 'No ibas en camino a ningún lado.' };
      if (u.hacia === BASE_ID) {
        p.ubicacion = { en: BASE_ID, hacia: null, desde: ahora, visita: null };
        return p;
      }
      p.tickets = mover(mios, uid, enTienda(u.hacia), 'Llegó');
      p.visitaLlegada = u.visita;
      p.ubicacion = { en: u.hacia, hacia: null, desde: ahora, visita: u.visita };
      return p;
    }

    case 'estoy': {
      if (u.hacia === acc.tienda) return { ...planear({ tipo: 'llegue' }, yo, tickets, ahora, nuevoId), accion: 'estoy en la tienda' };
      const p = vacio('estoy en la tienda');
      if (!u.hacia && u.en === acc.tienda) {
        // Ya estaba ahí y le asignaron algo de esa misma tienda: empieza a trabajarlo.
        p.tickets = mover(mios, uid, enTienda(acc.tienda), 'Llegó');
        if (!p.tickets.length) return { ...p, error: 'Ya estabas marcado en esa tienda.' };
        if (!u.visita) {
          const id = nuevoId(), aqui = mios.filter(enTienda(acc.tienda));
          p.visitaNueva = { id, tienda: acc.tienda, motivo: motivoDe(aqui), tickets: aqui.map((t) => t.id), salida: null, llegada: ahora };
          p.ubicacion = { ...u, visita: id };
        }
        return p;
      }
      const id = nuevoId();
      const aqui = mios.filter(enTienda(acc.tienda));
      p.tickets = [...mover(mios, uid, enTienda(acc.tienda), 'Llegó'),
        ...mover(mios, uid, (t) => t.tienda !== acc.tienda && ['En camino', 'Llegó'].includes(t.asignaciones[uid].estado), 'Visto')];
      p.visitaFin = u.visita;
      p.visitaNueva = { id, tienda: acc.tienda, motivo: motivoDe(aqui), tickets: aqui.map((t) => t.id), salida: null, llegada: ahora };
      p.ubicacion = { en: acc.tienda, hacia: null, desde: ahora, visita: id };
      return p;
    }

    case 'termine': {
      const p = vacio('terminé');
      const t = mios.find((x) => x.id === acc.ticket);
      if (!t) return { ...p, error: 'Ese ticket ya no está pendiente.' };
      if (u.hacia || u.en !== t.tienda) return { ...p, error: 'Primero marcá que llegaste a la tienda.' };
      if (t.asignaciones[uid].estado !== 'Llegó') return { ...p, error: 'Primero marcá que llegaste a la tienda.' };
      p.tickets = [{ id: t.id, estado: 'Terminó', nota: acc.nota, foto: acc.foto }];
      const quedan = mios.filter((x) => x.id !== t.id && x.tienda === t.tienda);
      if (!quedan.length && u.visita) {
        p.visitaFin = u.visita;
        p.ubicacion = { ...u, visita: null };
      }
      return p;
    }

    case 'base': {
      const p = vacio('regresar a la base');
      if (!u.hacia && u.en === BASE_ID) return { ...p, error: 'Ya estás en la base.' };
      if (u.hacia === BASE_ID) return { ...p, error: 'Ya vas para la base.' };
      p.tickets = mover(mios, uid, (t) => ['En camino', 'Llegó'].includes(t.asignaciones[uid].estado), 'Visto');
      p.visitaFin = u.visita;
      p.ubicacion = { en: u.en, hacia: BASE_ID, desde: ahora, visita: null };
      return p;
    }
  }
}
