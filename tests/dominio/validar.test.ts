import { describe, it, expect } from 'vitest';
import { validarTienda, validarUsuario, inicialesDe, leerCoordenadas } from '../../src/dominio/validar';
import { TIENDAS_INICIALES } from '../../src/dominio/datosIniciales';
import { hora, duracion } from '../../src/dominio/hora';

describe('validación', () => {
  it('las 21 tiendas iniciales son válidas y sin códigos repetidos', () => {
    expect(TIENDAS_INICIALES).toHaveLength(21);
    for (const t of TIENDAS_INICIALES) expect(validarTienda(t)).toEqual({});
    expect(new Set(TIENDAS_INICIALES.map((t) => t.codigo)).size).toBe(21);
  });

  it('rechaza tiendas con datos malos', () => {
    const e = validarTienda({ codigo: '38', nombre: 'X', ciudad: '', direccion: '', lat: 40, lng: 0 });
    expect(Object.keys(e).sort()).toEqual(['ciudad', 'codigo', 'direccion', 'lat', 'lng', 'nombre']);
  });

  it('valida usuarios', () => {
    expect(validarUsuario({ usuario: 'carlos.m', nombre: 'Carlos M', iniciales: 'CM', rol: 'tecnico', clave: '12345678' }, true)).toEqual({});
    const e = validarUsuario({ usuario: 'Carlos M', nombre: '', iniciales: 'c', rol: 'jefe', clave: '123' }, true);
    expect(Object.keys(e).sort()).toEqual(['clave', 'iniciales', 'nombre', 'rol', 'usuario']);
  });

  it('saca iniciales del nombre', () => {
    expect(inicialesDe('Wendy Rodríguez')).toBe('WR');
    expect(inicialesDe('Óscar')).toBe('ÓS');
  });

  it('lee coordenadas pegadas de Google Maps', () => {
    expect(leerCoordenadas('15.4964743, -87.9878599')).toEqual({ lat: 15.4964743, lng: -87.9878599 });
    expect(leerCoordenadas('basura')).toEqual({});
  });

  it('muestra la hora de Honduras aunque se guarde en UTC', () => {
    // 18:30 UTC = 12:30 p. m. en Honduras (UTC-6, sin horario de verano)
    expect(hora(new Date('2026-12-29T18:30:00Z'))).toMatch(/^12:30/);
    expect(duracion(55 * 60000)).toBe('55 min');
    expect(duracion(125 * 60000)).toBe('2 h 5 min');
  });
});
