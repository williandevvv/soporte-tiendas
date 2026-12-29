import { describe, it, expect } from 'vitest';
import { convertirFilas, columnaDe, leerTienda, leerPrioridad } from '../../src/dominio/importar';
import { validarTicket } from '../../src/dominio/validar';

const tiendas = new Set(['T38', 'T21', 'T50']);

describe('importar tickets', () => {
  it('reconoce encabezados en español, con o sin tildes', () => {
    expect(columnaDe('Número')).toBe('numero');
    expect(columnaDe('No. Ticket')).toBe(null);
    expect(columnaDe('Descripción')).toBe('problema');
    expect(columnaDe('PRIORIDAD')).toBe('prioridad');
    expect(columnaDe('Sucursal')).toBe('tienda');
  });
  it('lee la tienda como T38, 38 o "T38 Ciudad Satélite"', () => {
    expect(leerTienda('T38')).toBe('T38');
    expect(leerTienda('38')).toBe('T38');
    expect(leerTienda('t38 Ciudad Satélite')).toBe('T38');
  });
  it('lee la prioridad', () => {
    expect(leerPrioridad('ALTA')).toBe('Alta');
    expect(leerPrioridad('')).toBe('Media');
    expect(leerPrioridad('baja')).toBe('Baja');
    expect(leerPrioridad('rarísima')).toBe(null);
  });
  it('convierte filas válidas y explica las malas', () => {
    const r = convertirFilas([
      { Número: '10482', Tienda: 'T38', Problema: 'Caja 4 no imprime', Prioridad: 'Alta' },
      { Número: '10483', Tienda: '99', Problema: 'Sin red', Prioridad: 'Media' },
      { Número: '10482', Tienda: 'T21', Problema: 'Repetido', Prioridad: 'Baja' },
      { Número: '', Tienda: '', Problema: '', Prioridad: '' },
      { Número: '10484', Tienda: 'T50', Problema: 'Báscula', Prioridad: 'muy alta' },
    ], tiendas);
    expect(r).toHaveLength(4); // la fila vacía se ignora
    expect(r[0]).toMatchObject({ fila: 2, errores: [], datos: { numero: '10482', tienda: 'T38', prioridad: 'Alta' } });
    expect(r[1].errores).toContain('Elegí una tienda que exista.');
    expect(r[2].errores).toContain('Número repetido en el archivo.');
    expect(r[3].errores).toContain('Elegí Alta, Media o Baja.');
  });
  it('valida tickets y visitas', () => {
    expect(validarTicket({ tipo: 'ticket', numero: '10482', tienda: 'T38', problema: 'Caja', prioridad: 'Alta' }, tiendas)).toEqual({});
    expect(Object.keys(validarTicket({ tipo: 'ticket', numero: '10 48', tienda: 'T1', problema: 'x', prioridad: 'Urgente' }, tiendas)).sort())
      .toEqual(['numero', 'prioridad', 'problema', 'tienda']);
    expect(validarTicket({ tipo: 'visita', numero: null, tienda: 'T38', problema: 'Revisión de cámaras', prioridad: 'Media' }, tiendas)).toEqual({});
  });
});
