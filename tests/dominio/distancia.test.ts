import { describe, it, expect } from 'vitest';
import { km, ordenarPorCercania, enlaceGoogleMaps, describirUbicacion, type Lugares } from '../../src/dominio/distancia';
import { BASE_INICIAL, TIENDAS_INICIALES } from '../../src/dominio/datosIniciales';
import type { Usuario } from '../../src/dominio/tipos';

const lugares: Lugares = { base: BASE_INICIAL, tiendas: new Map(TIENDAS_INICIALES.map((t) => [t.codigo, t])) };
const T = (c: string) => lugares.tiendas.get(c)!;
const persona = (uid: string, en: string, hacia: string | null = null, activo = true): Usuario => ({
  uid, usuario: uid, nombre: uid, iniciales: 'XX', rol: 'tecnico', activo, ubicacion: { en, hacia, desde: null, visita: null },
});

describe('distancias', () => {
  it('calcula km en línea recta con valores razonables', () => {
    expect(km(T('T38'), T('T38'))).toBe(0);
    const d = km(T('T21'), T('T25')); // Pedregal → El Progreso
    expect(d).toBeGreaterThan(25);
    expect(d).toBeLessThan(30);
  });

  it('ordena del más cercano al más lejano, con los presentes primero', () => {
    const u = [persona('lejos', 'T25'), persona('base', 'base'), persona('aqui', 'T38'), persona('va', 'T41', 'T38'), persona('inactivo', 'T38', null, false)];
    const r = ordenarPorCercania(u, T('T38'), lugares);
    expect(r.map((c) => c.usuario.uid)).toEqual(['aqui', 'va', 'base', 'lejos']);
    expect(r[0].texto).toBe('Ya está en la tienda');
    expect(r[1].texto).toBe('Ya va para allá');
  });

  it('desempata por cantidad de tickets', () => {
    const u = [persona('a', 'T51'), persona('b', 'T51')];
    const r = ordenarPorCercania(u, T('T38'), lugares, (uid) => (uid === 'a' ? 3 : 1));
    expect(r.map((c) => c.usuario.uid)).toEqual(['b', 'a']);
  });

  it('describe la ubicación en español', () => {
    expect(describirUbicacion(persona('x', 'base'), lugares)).toBe('En la base');
    expect(describirUbicacion(persona('x', 'T38'), lugares)).toBe('En T38 Ciudad Satélite');
    expect(describirUbicacion(persona('x', 'base', 'T21'), lugares)).toBe('En camino a T21 Pedregal');
  });

  it('arma el enlace de Google Maps', () => {
    expect(enlaceGoogleMaps(T('T38'))).toBe('https://www.google.com/maps/dir/?api=1&destination=15.4964743,-87.9878599');
  });
});
