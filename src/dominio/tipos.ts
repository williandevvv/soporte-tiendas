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
  /** Visita abierta en este momento (id en la colección visitas), o null. */
  visita: string | null;
}

export interface EstadoAlertas {
  permiso: 'granted' | 'denied' | 'default' | 'no-disponible';
  instalada: boolean;
  sistema: string;   // "Android", "iPhone", "Windows"…
  fecha: Date;
}

export interface Usuario {
  uid: string;
  alertas?: EstadoAlertas | null;
  usuario: string;
  nombre: string;
  iniciales: string;
  rol: Rol;
  activo: boolean;
  ubicacion: Ubicacion;
}

export const BASE_ID = 'base';

export const ESTADOS = ['Avisado', 'Visto', 'En camino', 'Llegó', 'Terminó'] as const;
export type EstadoTecnico = (typeof ESTADOS)[number];
export type Prioridad = 'Alta' | 'Media' | 'Baja';
export const PRIORIDADES: Prioridad[] = ['Alta', 'Media', 'Baja'];
export type EstadoTicket = 'abierto' | 'resuelto' | 'cancelado';

export interface Asignacion { estado: EstadoTecnico; hora: Date; nota: string | null; foto: boolean }

/** Un ticket de Aranda o una visita sin ticket. */
export interface Ticket {
  id: string;
  tipo: 'ticket' | 'visita';
  numero: string | null;      // número de Aranda; null en visitas
  tienda: string;
  problema: string;           // en visitas: el motivo
  prioridad: Prioridad;
  estado: EstadoTicket;
  tecnicos: string[];
  asignaciones: Record<string, Asignacion>;
  pendientes: number;         // técnicos asignados que no han terminado
  notas: string;
  creado: Date;
  cerrado: Date | null;
}

export interface Visita {
  id: string;
  tecnico: string;
  tienda: string;
  motivo: string;
  tickets: string[];
  salida: Date | null;
  llegada: Date | null;
  fin: Date | null;
}

export interface Aviso {
  id: string;
  para: string;
  tipo: 'asignado' | 'cambio' | 'cancelado' | 'prueba';
  ticket: string | null;
  tienda: string | null;
  titulo: string;
  texto: string;
  prioridad: Prioridad | null;
  creado: Date | null;
  visto: boolean;
}
