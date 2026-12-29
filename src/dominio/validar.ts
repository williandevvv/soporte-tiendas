// Las mismas reglas se repiten en firestore.rules, que es lo que de verdad protege los datos.
import type { Rol } from './tipos';

export type Errores = Record<string, string>;

const texto = (v: unknown, min: number, max: number) =>
  typeof v === 'string' && v.trim().length >= min && v.trim().length <= max;

export const CODIGO_TIENDA = /^T[0-9]{1,4}$/;
export const USUARIO = /^[a-z0-9._-]{3,30}$/;
export const INICIALES = /^[A-ZÁÉÍÓÚÑ]{2,3}$/;

export function validarTienda(t: {
  codigo?: unknown; nombre?: unknown; ciudad?: unknown; direccion?: unknown; lat?: unknown; lng?: unknown;
}): Errores {
  const e: Errores = {};
  if (typeof t.codigo !== 'string' || !CODIGO_TIENDA.test(t.codigo)) e.codigo = 'Usá el formato T y números, como T38.';
  if (!texto(t.nombre, 2, 60)) e.nombre = 'Escribí un nombre de 2 a 60 letras.';
  if (!texto(t.ciudad, 2, 40)) e.ciudad = 'Escribí la ciudad.';
  if (!texto(t.direccion, 3, 160)) e.direccion = 'Escribí la dirección (hasta 160 letras).';
  if (typeof t.lat !== 'number' || !(t.lat >= 13 && t.lat <= 17)) e.lat = 'La latitud debe estar entre 13 y 17 (Honduras).';
  if (typeof t.lng !== 'number' || !(t.lng >= -90 && t.lng <= -83)) e.lng = 'La longitud debe estar entre -90 y -83 (Honduras).';
  return e;
}

export function validarUsuario(u: {
  usuario?: unknown; nombre?: unknown; iniciales?: unknown; rol?: unknown; clave?: unknown;
}, nuevo: boolean): Errores {
  const e: Errores = {};
  if (typeof u.usuario !== 'string' || !USUARIO.test(u.usuario)) e.usuario = 'De 3 a 30 letras minúsculas, números, punto o guion.';
  if (!texto(u.nombre, 2, 60)) e.nombre = 'Escribí el nombre (2 a 60 letras).';
  if (typeof u.iniciales !== 'string' || !INICIALES.test(u.iniciales)) e.iniciales = 'De 2 a 3 letras mayúsculas, como CM.';
  if (u.rol !== 'coordinador' && u.rol !== 'tecnico') e.rol = 'Elegí un rol.';
  if (nuevo && (typeof u.clave !== 'string' || u.clave.length < 8)) e.clave = 'La contraseña debe tener al menos 8 caracteres.';
  return e;
}

export const nombreRol = (r: Rol) => (r === 'coordinador' ? 'Coordinador' : 'Técnico');

export function inicialesDe(nombre: string): string {
  const p = nombre.normalize('NFC').trim().split(/\s+/).filter(Boolean);
  const s = (p.length > 1 ? p[0][0] + p[1][0] : (p[0] ?? '').slice(0, 2)).toUpperCase();
  return s.replace(/[^A-ZÁÉÍÓÚÑ]/g, '');
}

/** Acepta "15.4964, -87.9878" tal como lo copia Google Maps. */
export function leerCoordenadas(s: string): { lat?: number; lng?: number } {
  const m = s.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
  return m ? { lat: Number(m[1]), lng: Number(m[2]) } : {};
}

export const NUMERO_ARANDA = /^[A-Za-z0-9-]{1,30}$/;

export function validarTicket(t: { tipo: 'ticket' | 'visita'; numero?: unknown; tienda?: unknown; problema?: unknown; prioridad?: unknown; notas?: unknown },
  tiendas: Set<string>): Errores {
  const e: Errores = {};
  if (t.tipo === 'ticket' && (typeof t.numero !== 'string' || !NUMERO_ARANDA.test(t.numero)))
    e.numero = 'Escribí el número de Aranda (letras, números o guion).';
  if (typeof t.tienda !== 'string' || !tiendas.has(t.tienda)) e.tienda = 'Elegí una tienda que exista.';
  if (!texto(t.problema, 3, 300)) e.problema = t.tipo === 'visita' ? 'Escribí el motivo de la visita (3 a 300 letras).' : 'Describí el problema (3 a 300 letras).';
  if (t.prioridad !== 'Alta' && t.prioridad !== 'Media' && t.prioridad !== 'Baja') e.prioridad = 'Elegí Alta, Media o Baja.';
  if (t.notas !== undefined && (typeof t.notas !== 'string' || t.notas.length > 2000)) e.notas = 'Las notas pueden tener hasta 2000 letras.';
  return e;
}
