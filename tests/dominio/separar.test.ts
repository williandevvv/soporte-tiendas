import { describe, it, expect } from 'vitest';
import { separar, type Caja } from '../../src/dominio/separar';

const chocan = (a: Caja, b: Caja) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 0.01 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 - 0.01;

describe('separar puntos del mapa', () => {
  it('deja sin tocar los puntos que no se enciman', () => {
    const r = separar([{ id: 'a', x: 0, y: 0, w: 50, h: 30 }, { id: 'b', x: 200, y: 0, w: 50, h: 30 }]);
    expect(r.map((p) => [p.x, p.y])).toEqual([[0, 0], [200, 0]]);
  });

  it('separa puntos encimados, incluso en el mismo lugar exacto', () => {
    const cajas: Caja[] = Array.from({ length: 6 }, (_, i) => ({ id: `t${i}`, x: 100 + (i % 2), y: 100, w: 58, h: 36 }));
    const r = separar(cajas, 200);
    for (let i = 0; i < r.length; i++) for (let j = 0; j < i; j++) expect(chocan(r[i], r[j])).toBe(false);
  });

  it('no mueve los puntos fijos y recuerda el lugar original', () => {
    const r = separar([{ id: 'f', x: 0, y: 0, w: 70, h: 70, fijo: true }, { id: 'm', x: 5, y: 5, w: 58, h: 36 }]);
    expect(r[0]).toMatchObject({ x: 0, y: 0 });
    expect(r[1]).toMatchObject({ x0: 5, y0: 5 });
    expect(chocan(r[0], r[1])).toBe(false);
  });
});
