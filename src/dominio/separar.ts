/**
 * Separa los puntos del mapa que se enciman, para que siempre se puedan tocar.
 * Trabaja en pixeles de pantalla. Los puntos "fijos" no se mueven, pero empujan a los demás.
 */
export interface Caja { id: string; x: number; y: number; w: number; h: number; fijo?: boolean }
export interface Ubicada extends Caja { x0: number; y0: number }

export function separar(cajas: Caja[], vueltas = 80): Ubicada[] {
  const p: Ubicada[] = cajas.map((c) => ({ ...c, x0: c.x, y0: c.y }));
  for (let n = 0; n < vueltas; n++) {
    let choca = false;
    for (let i = 0; i < p.length; i++) {
      for (let j = 0; j < i; j++) {
        const a = p[i], b = p[j];
        if (a.fijo && b.fijo) continue;
        const dx = a.x - b.x, dy = a.y - b.y;
        const ox = (a.w + b.w) / 2 - Math.abs(dx), oy = (a.h + b.h) / 2 - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        choca = true;
        const ejeX = ox < oy;
        const m = (ejeX ? ox : oy) / 2 + 0.2;
        // Si están exactamente en el mismo lugar, se decide por el orden para no quedarse trabados.
        const s = (ejeX ? dx : dy) > 0 || ((ejeX ? dx : dy) === 0 && i > j) ? 1 : -1;
        const k: 'x' | 'y' = ejeX ? 'x' : 'y';
        if (!a.fijo) a[k] += s * m * (b.fijo ? 2 : 1);
        if (!b.fijo) b[k] -= s * m * (a.fijo ? 2 : 1);
      }
    }
    if (!choca) break;
  }
  return p;
}

export const seMovio = (u: Ubicada, umbral = 9) => Math.hypot(u.x - u.x0, u.y - u.y0) > umbral;
