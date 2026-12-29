import { describe, it, expect } from 'vitest';
import { puedePasar, cargaPorTecnico, abiertosPorTienda, pendientesDe } from '../../src/dominio/estados';
import { planear } from '../../src/dominio/acciones';
import type { EstadoTecnico, Ticket, Usuario, Ubicacion } from '../../src/dominio/tipos';

const ahora = new Date('2026-12-29T15:00:00Z');
let n = 0;
const nuevoId = () => `v${++n}`;

const yo = (ubicacion: Partial<Ubicacion> = {}): Usuario => ({
  uid: 'ana', usuario: 'ana', nombre: 'Ana', iniciales: 'AN', rol: 'tecnico', activo: true,
  ubicacion: { en: 'base', hacia: null, desde: null, visita: null, ...ubicacion },
});
const ticket = (id: string, tienda: string, estados: Record<string, EstadoTecnico>, extra: Partial<Ticket> = {}): Ticket => ({
  id, tipo: 'ticket', numero: id, tienda, problema: `Problema ${id}`, prioridad: 'Alta', estado: 'abierto',
  tecnicos: Object.keys(estados),
  asignaciones: Object.fromEntries(Object.entries(estados).map(([u, e]) => [u, { estado: e, hora: ahora, nota: null, foto: false }])),
  pendientes: Object.values(estados).filter((e) => e !== 'Terminó').length, notas: '', creado: ahora, cerrado: null, ...extra,
});

describe('estados del técnico', () => {
  it('solo avanza, con "Terminó" después de "Llegó"', () => {
    expect(puedePasar('Avisado', 'Visto')).toBe(true);
    expect(puedePasar('Avisado', 'En camino')).toBe(true);
    expect(puedePasar('Visto', 'Llegó')).toBe(true);
    expect(puedePasar('Llegó', 'Terminó')).toBe(true);
    expect(puedePasar('En camino', 'Terminó')).toBe(false);
    expect(puedePasar('Avisado', 'Terminó')).toBe(false);
    expect(puedePasar('Llegó', 'En camino')).toBe(false);
  });
  it('puede volver a "Visto" si se fue a otra tienda, pero nada cambia después de terminar', () => {
    expect(puedePasar('En camino', 'Visto')).toBe(true);
    expect(puedePasar('Llegó', 'Visto')).toBe(true);
    expect(puedePasar('Terminó', 'Visto')).toBe(false);
    expect(puedePasar('Visto', 'Visto')).toBe(false);
  });
  it('cuenta tickets por técnico y por tienda', () => {
    const ts = [
      ticket('1', 'T38', { ana: 'Avisado', beto: 'Terminó' }),
      ticket('2', 'T38', { ana: 'Llegó' }),
      ticket('3', 'T21', { beto: 'Visto' }),
      ticket('4', 'T21', { beto: 'Visto' }, { estado: 'cancelado' }),
    ];
    expect(Object.fromEntries(cargaPorTecnico(ts))).toEqual({ ana: 2, beto: 1 });
    expect(Object.fromEntries(abiertosPorTienda(ts))).toEqual({ T38: 2, T21: 1 });
    expect(pendientesDe(ts, 'beto').map((t) => t.id)).toEqual(['3']);
  });
});

describe('botones del técnico', () => {
  it('"Voy en camino": pasa los tickets de esa tienda y abre una visita con hora de salida', () => {
    const ts = [ticket('1', 'T38', { ana: 'Avisado' }), ticket('2', 'T21', { ana: 'Visto' })];
    const p = planear({ tipo: 'voy', tienda: 'T38' }, yo(), ts, ahora, nuevoId);
    expect(p.error).toBeUndefined();
    expect(p.tickets).toEqual([{ id: '1', estado: 'En camino' }]);
    expect(p.ubicacion).toMatchObject({ en: 'base', hacia: 'T38', desde: ahora });
    expect(p.visitaNueva).toMatchObject({ tienda: 'T38', salida: ahora, llegada: null, tickets: ['1'] });
    expect(p.visitaNueva!.motivo).toContain('#1 Problema 1');
  });

  it('"Llegué": marca llegada en la visita y en los tickets', () => {
    const ts = [ticket('1', 'T38', { ana: 'En camino' })];
    const p = planear({ tipo: 'llegue' }, yo({ hacia: 'T38', visita: 'v9' }), ts, ahora, nuevoId);
    expect(p.tickets).toEqual([{ id: '1', estado: 'Llegó' }]);
    expect(p.visitaLlegada).toBe('v9');
    expect(p.ubicacion).toMatchObject({ en: 'T38', hacia: null, visita: 'v9' });
  });

  it('"¿Estás en una tienda?" sin que lo hayan mandado: abre visita con llegada', () => {
    const p = planear({ tipo: 'estoy', tienda: 'T50' }, yo(), [], ahora, nuevoId);
    expect(p.visitaNueva).toMatchObject({ tienda: 'T50', salida: null, llegada: ahora, motivo: 'Visita por su cuenta' });
    expect(p.ubicacion).toMatchObject({ en: 'T50', hacia: null });
  });

  it('cambiar de tienda cierra la visita anterior y devuelve los tickets de allá a "Visto"', () => {
    const ts = [ticket('1', 'T38', { ana: 'Llegó' }), ticket('2', 'T21', { ana: 'Avisado' })];
    const p = planear({ tipo: 'voy', tienda: 'T21' }, yo({ en: 'T38', visita: 'v1' }), ts, ahora, nuevoId);
    expect(p.visitaFin).toBe('v1');
    expect(p.tickets).toEqual([{ id: '2', estado: 'En camino' }, { id: '1', estado: 'Visto' }]);
  });

  it('"Terminé" solo si está en la tienda; cierra la visita cuando ya no le queda nada ahí', () => {
    const ts = [ticket('1', 'T38', { ana: 'Llegó' }), ticket('2', 'T38', { ana: 'Llegó' })];
    const fuera = planear({ tipo: 'termine', ticket: '1', nota: null, foto: false }, yo({ en: 'base' }), ts, ahora, nuevoId);
    expect(fuera.error).toBe('Primero marcá que llegaste a la tienda.');

    const u = yo({ en: 'T38', visita: 'v1' });
    const p1 = planear({ tipo: 'termine', ticket: '1', nota: 'Cambié el cable', foto: true }, u, ts, ahora, nuevoId);
    expect(p1.tickets).toEqual([{ id: '1', estado: 'Terminó', nota: 'Cambié el cable', foto: true }]);
    expect(p1.visitaFin).toBeNull(); // todavía le queda el ticket 2

    const ts2 = [ticket('1', 'T38', { ana: 'Terminó' }), ticket('2', 'T38', { ana: 'Llegó' })];
    const p2 = planear({ tipo: 'termine', ticket: '2', nota: null, foto: false }, u, ts2, ahora, nuevoId);
    expect(p2.visitaFin).toBe('v1');
    expect(p2.ubicacion).toMatchObject({ en: 'T38', visita: null });
  });

  it('"Regresar a la base" y después "Llegué"', () => {
    const p = planear({ tipo: 'base' }, yo({ en: 'T38', visita: 'v1' }), [], ahora, nuevoId);
    expect(p.ubicacion).toMatchObject({ en: 'T38', hacia: 'base', visita: null });
    expect(p.visitaFin).toBe('v1');
    const q = planear({ tipo: 'llegue' }, yo({ en: 'T38', hacia: 'base' }), [], ahora, nuevoId);
    expect(q.ubicacion).toMatchObject({ en: 'base', hacia: null });
  });

  it('si ya estaba en la tienda y le asignan algo ahí, "Ya estoy aquí" lo pasa a "Llegó"', () => {
    const ts = [ticket('1', 'T38', { ana: 'Visto' })];
    const p = planear({ tipo: 'estoy', tienda: 'T38' }, yo({ en: 'T38', visita: null }), ts, ahora, nuevoId);
    expect(p.error).toBeUndefined();
    expect(p.tickets).toEqual([{ id: '1', estado: 'Llegó' }]);
    expect(p.visitaNueva).toMatchObject({ tienda: 'T38', llegada: ahora, tickets: ['1'] });
    expect(p.ubicacion).toMatchObject({ en: 'T38', visita: p.visitaNueva!.id });
  });

  it('no repite acciones que no tienen sentido', () => {
    expect(planear({ tipo: 'estoy', tienda: 'T38' }, yo({ en: 'T38' }), [], ahora, nuevoId).error).toBe('Ya estabas marcado en esa tienda.');
    expect(planear({ tipo: 'llegue' }, yo(), [], ahora, nuevoId).error).toBe('No ibas en camino a ningún lado.');
    expect(planear({ tipo: 'base' }, yo(), [], ahora, nuevoId).error).toBe('Ya estás en la base.');
  });

  it('ignora tickets de otros técnicos y los ya terminados', () => {
    const ts = [ticket('1', 'T38', { beto: 'Avisado' }), ticket('2', 'T38', { ana: 'Terminó', beto: 'Llegó' })];
    const p = planear({ tipo: 'voy', tienda: 'T38' }, yo(), ts, ahora, nuevoId);
    expect(p.tickets).toEqual([]);
  });
});
