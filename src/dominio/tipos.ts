export type Rol = 'coordinador' | 'tecnico';

export interface Punto { lat: number; lng: number }

export interface Tienda extends Punto {
  codigo: string;      // "T38"; también es el id del documento
  nombre: string;      // "Ciudad Satélite"
  ciudad: string;
  direccion: string;
  activa: boolean;
}

export interface Base extends Punto { nombre: string; direccion: string }

/** Dónde está el técnico según lo que él mismo marcó. Nunca GPS. */
export interface Ubicacion {
  en: string;            // código de tienda o "base"
  hacia: string | null;  // código de tienda o "base" si va en camino
  desde: Date | null;
}

export interface Usuario {
  uid: string;
  usuario: string;
  nombre: string;
  iniciales: string;
  rol: Rol;
  activo: boolean;
  ubicacion: Ubicacion;
}

export const BASE_ID = 'base';
