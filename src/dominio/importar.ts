/**
 * Convierte las filas de un CSV o Excel en tickets. Acepta encabezados en español con o sin tildes,
 * en cualquier orden. La tienda puede venir como "T38", "38" o "T38 Ciudad Satélite".
 */
import type { Prioridad } from './tipos';
import { validarTicket } from './validar';

export interface FilaImportada {
  fila: number;
  datos: { tipo: 'ticket'; numero: string; tienda: string; problema: string; prioridad: Prioridad; notas: string };
  errores: string[];
}

const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const COLUMNAS: Record<string, string[]> = {
  numero: ['numero', 'no', 'num', 'ticket', 'numero de ticket', 'caso', 'id', 'aranda', 'numero aranda'],
  tienda: ['tienda', 'sucursal', 'codigo tienda', 'local'],
  problema: ['problema', 'descripcion', 'asunto', 'detalle', 'falla'],
  prioridad: ['prioridad', 'urgencia'],
  notas: ['notas', 'nota', 'observaciones', 'comentarios'],
};

export function columnaDe(encabezado: string): string | null {
  const h = sinTildes(encabezado).replace(/[.#:_]/g, ' ').replace(/\s+/g, ' ').trim();
  for (const [campo, nombres] of Object.entries(COLUMNAS)) if (nombres.includes(h)) return campo;
  return null;
}

export function leerTienda(v: string): string {
  const m = String(v).trim().toUpperCase().match(/^T?\s*(\d{1,4})\b/);
  return m ? `T${Number(m[1])}` : String(v).trim().toUpperCase();
}

export function leerPrioridad(v: string): Prioridad | null {
  const p = sinTildes(String(v));
  if (['alta', 'a', '1', 'urgente', 'critica'].includes(p)) return 'Alta';
  if (['media', 'm', '2', 'normal', ''].includes(p)) return 'Media';
  if (['baja', 'b', '3'].includes(p)) return 'Baja';
  return null;
}

export function convertirFilas(filas: Record<string, unknown>[], tiendas: Set<string>): FilaImportada[] {
  const vistos = new Set<string>();
  return filas.map((crudo, i) => {
    const f: Record<string, string> = {};
    for (const [k, v] of Object.entries(crudo)) {
      const c = columnaDe(k);
      if (c && f[c] === undefined) f[c] = v === null || v === undefined ? '' : String(v).trim();
    }
    const prioridad = leerPrioridad(f.prioridad ?? '');
    const datos = {
      tipo: 'ticket' as const,
      numero: (f.numero ?? '').replace(/^#/, ''),
      tienda: leerTienda(f.tienda ?? ''),
      problema: f.problema ?? '',
      prioridad: prioridad ?? 'Media',
      notas: f.notas ?? '',
    };
    const e = validarTicket({ ...datos, prioridad: prioridad ?? 'x' }, tiendas);
    const errores = Object.values(e);
    if (datos.numero && vistos.has(datos.numero)) errores.push('Número repetido en el archivo.');
    vistos.add(datos.numero);
    return { fila: i + 2, datos, errores };
  }).filter((x) => Object.values(filas[x.fila - 2]).some((v) => String(v ?? '').trim() !== ''));
}
