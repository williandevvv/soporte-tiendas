import {
  collection, doc, onSnapshot, writeBatch, serverTimestamp, query, orderBy, limit, where, Timestamp, getDoc,
  type DocumentData, type Unsubscribe, type WriteBatch,
} from 'firebase/firestore';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { connectAuthEmulator } from 'firebase/auth';
import { db, auth, configFirebase, correoDe, USAR_EMULADORES } from '../firebase';
import type { Asignacion, Aviso, Base, Prioridad, Rol, Ticket, Tienda, Ubicacion, Usuario, Visita } from '../dominio/tipos';
import { BASE_ID } from '../dominio/tipos';
import type { Plan } from '../dominio/acciones';

// ---------- Conversión ----------

const fecha = (v: unknown): Date | null => (v instanceof Timestamp ? v.toDate() : null);
const ts = (d: Date | null) => (d ? Timestamp.fromDate(d) : null);

const aUbicacion = (u: DocumentData | undefined): Ubicacion => ({
  en: u?.en ?? BASE_ID, hacia: u?.hacia ?? null, desde: fecha(u?.desde), visita: u?.visita ?? null,
});
const ubicacionGuardable = (u: Ubicacion) => ({ en: u.en, hacia: u.hacia, desde: ts(u.desde), visita: u.visita });

const aUsuario = (uid: string, d: DocumentData): Usuario => ({
  uid, usuario: d.usuario, nombre: d.nombre, iniciales: d.iniciales, rol: d.rol, activo: d.activo, ubicacion: aUbicacion(d.ubicacion),
  alertas: d.alertas ? { permiso: d.alertas.permiso, instalada: !!d.alertas.instalada, sistema: d.alertas.sistema, fecha: fecha(d.alertas.fecha) ?? new Date(0) } : null,
});

function aTicket(id: string, d: DocumentData): Ticket {
  const asignaciones: Record<string, Asignacion> = {};
  for (const [uid, a] of Object.entries((d.asignaciones ?? {}) as Record<string, DocumentData>))
    asignaciones[uid] = { estado: a.estado, hora: fecha(a.hora) ?? new Date(0), nota: a.nota ?? null, foto: !!a.foto };
  return {
    id, tipo: d.tipo, numero: d.numero ?? null, tienda: d.tienda, problema: d.problema, prioridad: d.prioridad, estado: d.estado,
    tecnicos: d.tecnicos ?? [], asignaciones, pendientes: d.pendientes ?? 0, notas: d.notas ?? '',
    creado: fecha(d.creado) ?? new Date(), cerrado: fecha(d.cerrado),
  };
}

const ticketGuardable = (t: Ticket) => ({
  tipo: t.tipo, numero: t.numero, tienda: t.tienda, problema: t.problema, prioridad: t.prioridad, estado: t.estado,
  tecnicos: t.tecnicos,
  asignaciones: Object.fromEntries(Object.entries(t.asignaciones).map(([uid, a]) => [uid, { ...a, hora: Timestamp.fromDate(a.hora) }])),
  pendientes: t.pendientes, notas: t.notas, creado: Timestamp.fromDate(t.creado), actualizado: serverTimestamp(), cerrado: ts(t.cerrado),
});

const aAviso = (id: string, d: DocumentData): Aviso => ({
  id, para: d.para, tipo: d.tipo, ticket: d.ticket ?? null, tienda: d.tienda ?? null, titulo: d.titulo, texto: d.texto,
  prioridad: d.prioridad ?? null, creado: fecha(d.creado), visto: !!d.visto,
});

const aVisita = (id: string, d: DocumentData): Visita => ({
  id, tecnico: d.tecnico, tienda: d.tienda, motivo: d.motivo, tickets: d.tickets ?? [],
  salida: fecha(d.salida), llegada: fecha(d.llegada), fin: fecha(d.fin),
});

// ---------- Lectura en vivo ----------

export const escucharUsuario = (uid: string, cb: (u: Usuario | null) => void, err: (e: Error) => void): Unsubscribe =>
  onSnapshot(doc(db, 'usuarios', uid), (s) => cb(s.exists() ? aUsuario(s.id, s.data()) : null), err);

export const escucharUsuarios = (cb: (u: Usuario[]) => void): Unsubscribe =>
  onSnapshot(collection(db, 'usuarios'), (s) =>
    cb(s.docs.map((d) => aUsuario(d.id, d.data())).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))));

export const escucharTiendas = (cb: (t: Tienda[]) => void): Unsubscribe =>
  onSnapshot(collection(db, 'tiendas'), (s) =>
    cb(s.docs.map((d) => {
      const x = d.data();
      return { codigo: d.id, nombre: x.nombre, ciudad: x.ciudad, direccion: x.direccion, lat: x.lat, lng: x.lng, activa: x.activa };
    }).sort((a, b) => a.ciudad.localeCompare(b.ciudad, 'es') || a.codigo.localeCompare(b.codigo, 'es', { numeric: true }))));

export const escucharBase = (cb: (b: Base | null) => void): Unsubscribe =>
  onSnapshot(doc(db, 'config', 'base'), (s) => {
    const x = s.data();
    cb(x ? { nombre: x.nombre, direccion: x.direccion, lat: x.lat, lng: x.lng } : null);
  });

/** Coordinador: todos los tickets abiertos. */
export const escucharTicketsAbiertos = (cb: (t: Ticket[]) => void, err?: (e: Error) => void): Unsubscribe =>
  onSnapshot(query(collection(db, 'tickets'), where('estado', '==', 'abierto')),
    (s) => cb(s.docs.map((d) => aTicket(d.id, d.data()))), err);

/** Técnico: solo los suyos (las reglas no dejan pedir otros). */
export const escucharMisTickets = (uid: string, cb: (t: Ticket[]) => void, err?: (e: Error) => void): Unsubscribe =>
  onSnapshot(query(collection(db, 'tickets'), where('tecnicos', 'array-contains', uid), where('estado', '==', 'abierto')),
    (s) => cb(s.docs.map((d) => aTicket(d.id, d.data()))), err);

export const escucharMisAvisos = (uid: string, cb: (a: Aviso[]) => void): Unsubscribe =>
  onSnapshot(query(collection(db, 'avisos'), where('para', '==', uid), where('visto', '==', false), orderBy('creado', 'desc'), limit(20)),
    (s) => cb(s.docs.map((d) => aAviso(d.id, d.data()))));

export async function leerVisita(id: string): Promise<Visita | null> {
  const s = await getDoc(doc(db, 'visitas', id));
  return s.exists() ? aVisita(s.id, s.data()) : null;
}

export interface Registro { id: string; actorNombre: string; accion: string; sobre: string; fecha: Date | null }
export const escucharAuditoria = (cb: (r: Registro[]) => void): Unsubscribe =>
  onSnapshot(query(collection(db, 'auditoria'), orderBy('fecha', 'desc'), limit(100)), (s) =>
    cb(s.docs.map((d) => {
      const x = d.data();
      const dsp = x.despues ?? {};
      const rutas: string[] = x.rutas ?? (x.ruta ? [x.ruta] : []);
      const sobre = dsp.codigo ? `${dsp.codigo} ${dsp.nombre}`
        : dsp.problema ? `${dsp.numero ? `#${dsp.numero} ` : ''}${dsp.problema}`
        : dsp.nombre ?? describirRutas(rutas);
      return { id: d.id, actorNombre: x.actorNombre, accion: x.accion, sobre, fecha: x.fecha?.toDate?.() ?? null };
    })));

/** "tickets/10482, usuarios/x, visitas/y" → "ticket 10482, ubicación, registro de visita". */
function describirRutas(rutas: string[]): string {
  return rutas.map((r) => {
    const [col, id] = r.split('/');
    if (col === 'tickets') return /^[A-Za-z0-9-]{1,30}$/.test(id) && id.length < 20 ? `ticket ${id}` : 'visita sin ticket';
    if (col === 'usuarios') return 'ubicación';
    if (col === 'visitas') return 'registro de visita';
    return r;
  }).filter((x, i, l) => l.indexOf(x) === i).join(', ');
}

// ---------- Escritura con auditoría ----------

let nombreActor = '';
export const fijarActor = (nombre: string) => { nombreActor = nombre; };

/**
 * Arma una operación con su registro de auditoría. Todo lo que se agregue con poner()
 * se guarda junto con el registro: o se guarda todo, o nada.
 */
function operacion(accion: string, toque?: Date) {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Tu sesión terminó. Volvé a entrar.');
  const b: WriteBatch = writeBatch(db);
  const reg = doc(collection(db, 'auditoria'));
  const rutas: string[] = [];
  const despues: Record<string, unknown> = {};
  let antes: unknown = null;
  return {
    reg,
    poner(col: string, id: string, datos: Record<string, unknown>, previo?: unknown) {
      const ruta = `${col}/${id}`;
      rutas.push(ruta);
      despues[ruta] = datos;
      if (previo !== undefined && antes === null) antes = previo;
      b.set(doc(db, col, id), { ...datos, auditoria: reg.id });
    },
    /** Cambia solo algunos campos (lo usa el técnico: las reglas revisan exactamente qué tocó). */
    actualizar(col: string, id: string, campos: Record<string, unknown>) {
      const ruta = `${col}/${id}`;
      rutas.push(ruta);
      despues[ruta] = campos;
      b.update(doc(db, col, id), { ...campos, auditoria: reg.id });
    },
    agregar(fn: (b: WriteBatch) => void) { fn(b); },
    async guardar(): Promise<'enviado' | 'pendiente'> {
      const unico = rutas.length === 1 ? despues[rutas[0]] : despues;
      b.set(reg, {
        actor: uid, actorNombre: nombreActor, accion, rutas, antes: limpiar(antes), despues: limpiar(unico), fecha: serverTimestamp(),
        ...(toque ? { toque: Timestamp.fromDate(toque) } : {}),
      });
      const p = b.commit();
      // Sin señal, Firestore lo guarda en el teléfono y lo manda solo al volver la conexión.
      if (!navigator.onLine) { p.catch(() => {}); return 'pendiente'; }
      await p;
      return 'enviado';
    },
  };
}

/** Firestore no acepta valores undefined, ni marcas de tiempo "del servidor" dentro de la auditoría. */
function limpiar(v: unknown): unknown {
  if (v === undefined) return null;
  if (v instanceof Date) return Timestamp.fromDate(v);
  if (v instanceof Timestamp || v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(limpiar);
  if ((v as { _methodName?: string })._methodName) return null; // serverTimestamp()
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, limpiar(x)]));
}

const sinUid = ({ uid: _uid, alertas, ...u }: Usuario) => ({
  ...u, ubicacion: ubicacionGuardable(u.ubicacion),
  ...(alertas ? { alertas: { ...alertas, fecha: Timestamp.fromDate(alertas.fecha) } } : {}),
});

export async function guardarTienda(t: Tienda, antes: Tienda | null) {
  const o = operacion(antes ? (antes.activa !== t.activa ? (t.activa ? 'activar tienda' : 'desactivar tienda') : 'editar tienda') : 'crear tienda');
  o.poner('tiendas', t.codigo, { ...t }, antes);
  await o.guardar();
}

export async function guardarBase(b: Base, antes: Base | null) {
  const o = operacion('editar base');
  o.poner('config', 'base', { ...b }, antes);
  await o.guardar();
}

export async function actualizarUsuario(u: Usuario, antes: Usuario) {
  const o = operacion(antes.activo !== u.activo ? (u.activo ? 'activar usuario' : 'desactivar usuario') : 'editar usuario');
  o.poner('usuarios', u.uid, sinUid(u), sinUid(antes));
  await o.guardar();
}

/**
 * Crea la cuenta de ingreso y el perfil. La cuenta se crea en una conexión aparte para
 * que el coordinador no pierda su propia sesión.
 */
export async function crearUsuario(datos: { usuario: string; nombre: string; iniciales: string; rol: Rol; clave: string }) {
  const temp = initializeApp(configFirebase, `alta-${Date.now()}`);
  try {
    const a2 = getAuth(temp);
    if (USAR_EMULADORES) connectAuthEmulator(a2, `http://${location.hostname || 'localhost'}:9099`, { disableWarnings: true });
    let uid: string;
    try {
      uid = (await createUserWithEmailAndPassword(a2, correoDe(datos.usuario), datos.clave)).user.uid;
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'auth/email-already-in-use') throw new Error('Ese nombre de usuario ya existe.');
      if (code === 'auth/weak-password') throw new Error('La contraseña es muy débil.');
      throw e;
    }
    await signOut(a2);
    const u: Usuario = {
      uid, usuario: datos.usuario, nombre: datos.nombre.trim(), iniciales: datos.iniciales, rol: datos.rol,
      activo: true, ubicacion: { en: BASE_ID, hacia: null, desde: null, visita: null },
    };
    const o = operacion('crear usuario');
    o.poner('usuarios', uid, sinUid(u));
    await o.guardar();
  } finally {
    await deleteApp(temp);
  }
}

// ---------- Tickets (coordinador) ----------

export interface DatosTicket { tipo: 'ticket' | 'visita'; numero: string | null; tienda: string; problema: string; prioridad: Prioridad; notas: string }

/** Crea un ticket nuevo (sin técnicos todavía). En visitas el id es automático. */
export async function crearTicket(d: DatosTicket, tecnicos: string[] = [], nombreTienda = ''): Promise<string> {
  const id = d.tipo === 'ticket' ? d.numero! : doc(collection(db, 'tickets')).id;
  const ahora = new Date();
  const t: Ticket = {
    id, ...d, estado: 'abierto', tecnicos, pendientes: tecnicos.length, creado: ahora, cerrado: null,
    asignaciones: Object.fromEntries(tecnicos.map((u) => [u, { estado: 'Avisado' as const, hora: ahora, nota: null, foto: false }])),
  };
  const o = operacion(d.tipo === 'ticket' ? 'crear ticket' : 'crear visita');
  o.poner('tickets', id, ticketGuardable(t));
  avisar(o, tecnicos, 'asignado', t, nombreTienda);
  await o.guardar();
  return id;
}

/** Varios tickets de una vez (importación). Se guardan de 100 en 100. */
export async function importarTickets(lista: DatosTicket[]): Promise<number> {
  for (let i = 0; i < lista.length; i += 100) {
    const o = operacion('importar tickets');
    for (const d of lista.slice(i, i + 100)) {
      const t: Ticket = { id: d.numero!, ...d, estado: 'abierto', tecnicos: [], asignaciones: {}, pendientes: 0, creado: new Date(), cerrado: null };
      o.poner('tickets', t.id, ticketGuardable(t));
    }
    await o.guardar();
  }
  return lista.length;
}

function avisar(o: ReturnType<typeof operacion>, para: string[], tipo: Aviso['tipo'], t: Ticket, nombreTienda: string) {
  const lugar = `${t.tienda}${nombreTienda ? ' ' + nombreTienda : ''}`;
  const titulo = tipo === 'asignado' ? `Te toca ir a ${lugar}`
    : tipo === 'cancelado' ? `Ya no tenés que ir a ${lugar}` : `Cambio en ${lugar}`;
  const texto = tipo === 'asignado'
    ? `${t.numero ? `Ticket ${t.numero}: ` : ''}${t.problema}${t.tipo === 'ticket' ? `. Prioridad ${t.prioridad.toLowerCase()}` : ''}`
    : tipo === 'cancelado' ? `${t.problema}. El coordinador lo canceló o se lo pasó a otra persona.` : t.problema;
  o.agregar((b) => {
    for (const uid of para) {
      b.set(doc(collection(db, 'avisos')), {
        para: uid, tipo, ticket: t.id, tienda: t.tienda, titulo, texto: texto.slice(0, 400),
        prioridad: t.tipo === 'ticket' ? t.prioridad : null, creado: serverTimestamp(), visto: false,
      });
    }
  });
}

/**
 * Asigna o reasigna técnicos. Los que se quedan conservan su estado; los nuevos quedan "Avisado";
 * a los que salen les llega un aviso del cambio.
 */
export async function asignar(t: Ticket, tecnicos: string[], nombreTienda: string) {
  const ahora = new Date();
  const asignaciones: Record<string, Asignacion> = {};
  for (const uid of tecnicos) asignaciones[uid] = t.asignaciones[uid] ?? { estado: 'Avisado', hora: ahora, nota: null, foto: false };
  const nuevos = tecnicos.filter((u) => !t.asignaciones[u]);
  const salen = t.tecnicos.filter((u) => !tecnicos.includes(u));
  const pendientes = Object.values(asignaciones).filter((a) => a.estado !== 'Terminó').length;
  const n: Ticket = { ...t, tecnicos, asignaciones, pendientes, estado: tecnicos.length && !pendientes ? 'resuelto' : 'abierto', cerrado: tecnicos.length && !pendientes ? ahora : null };
  const o = operacion(t.tecnicos.length ? 'reasignar' : 'asignar');
  o.poner('tickets', t.id, ticketGuardable(n), { tecnicos: t.tecnicos });
  avisar(o, nuevos, 'asignado', n, nombreTienda);
  avisar(o, salen, 'cancelado', n, nombreTienda);
  await o.guardar();
}

export async function cancelarTicket(t: Ticket, nombreTienda: string) {
  const o = operacion(t.tipo === 'visita' ? 'cancelar visita' : 'cancelar ticket');
  o.poner('tickets', t.id, ticketGuardable({ ...t, estado: 'cancelado', cerrado: new Date() }), { estado: t.estado });
  avisar(o, t.tecnicos.filter((u) => t.asignaciones[u]?.estado !== 'Terminó'), 'cancelado', t, nombreTienda);
  await o.guardar();
}

export async function cerrarTicket(t: Ticket) {
  const o = operacion('cerrar ticket');
  o.poner('tickets', t.id, ticketGuardable({ ...t, estado: 'resuelto', cerrado: new Date() }), { estado: t.estado });
  await o.guardar();
}

export async function editarTicket(t: Ticket, cambios: Partial<Pick<Ticket, 'problema' | 'prioridad' | 'notas'>>) {
  const o = operacion('editar ticket');
  o.poner('tickets', t.id, ticketGuardable({ ...t, ...cambios }), { problema: t.problema, prioridad: t.prioridad, notas: t.notas });
  await o.guardar();
}

export async function existeTicket(numero: string) {
  return (await getDoc(doc(db, 'tickets', numero))).exists();
}

// ---------- Botones del técnico ----------

export const nuevoIdVisita = () => doc(collection(db, 'visitas')).id;

/**
 * Guarda lo que planeó dominio/acciones.ts: su estado en los tickets, su ubicación y la visita.
 * La hora es la del momento en que tocó el botón, aunque se envíe después.
 */
export async function ejecutarPlan(plan: Plan, yo: Usuario, tickets: Ticket[], ahora: Date, foto?: string | null): Promise<'enviado' | 'pendiente'> {
  const o = operacion(plan.accion, ahora);
  for (const c of plan.tickets) {
    const t = tickets.find((x) => x.id === c.id)!;
    const a = t.asignaciones[yo.uid];
    const asign: Asignacion = { estado: c.estado, hora: ahora, nota: c.nota ?? a.nota, foto: c.foto ?? a.foto };
    const pendientes = t.pendientes - (c.estado === 'Terminó' ? 1 : 0);
    o.actualizar('tickets', t.id, {
      [`asignaciones.${yo.uid}`]: { ...asign, hora: Timestamp.fromDate(ahora) },
      pendientes,
      estado: pendientes === 0 ? 'resuelto' : 'abierto',
      cerrado: pendientes === 0 ? serverTimestamp() : null,
      actualizado: serverTimestamp(),
    });
    if (foto && c.estado === 'Terminó') {
      o.agregar((b) => b.set(doc(db, 'fotos', `${t.id}_${yo.uid}`), { ticket: t.id, tecnico: yo.uid, datos: foto, creado: serverTimestamp() }));
    }
  }
  if (plan.ubicacion) o.actualizar('usuarios', yo.uid, { ubicacion: ubicacionGuardable(plan.ubicacion) });
  const visitaVacia = { tecnico: yo.uid, salida: null, llegada: null, fin: null };
  if (plan.visitaFin) {
    const v = await leerVisitaSegura(plan.visitaFin);
    if (!v || !v.fin) o.actualizar('visitas', plan.visitaFin, { fin: Timestamp.fromDate(ahora) });
  }
  if (plan.visitaLlegada) {
    const v = await leerVisitaSegura(plan.visitaLlegada);
    if (!v || !v.llegada) o.actualizar('visitas', plan.visitaLlegada, { llegada: Timestamp.fromDate(ahora) });
  }
  if (plan.visitaNueva) {
    const v = plan.visitaNueva;
    o.poner('visitas', v.id, { ...visitaVacia, tienda: v.tienda, motivo: v.motivo, tickets: v.tickets, salida: ts(v.salida), llegada: ts(v.llegada) });
  }
  return o.guardar();
}

/** Sin señal, la lectura puede fallar: en ese caso se usa lo que haya en el teléfono. */
async function leerVisitaSegura(id: string) {
  try { return await leerVisita(id); } catch { return null; }
}

/** Guarda si esta persona tiene las alertas activas en su teléfono. */
export async function guardarEstadoAlertas(uid: string, a: { permiso: string; instalada: boolean; sistema: string }) {
  const o = operacion('estado de alertas');
  o.actualizar('usuarios', uid, { alertas: { ...a, fecha: Timestamp.now() } });
  await o.guardar();
}

/** Aviso de prueba: aparece en la app de esa persona y, si tiene alertas activas, como alerta del sistema. */
export async function enviarAvisoPrueba(para: string) {
  const b = writeBatch(db);
  b.set(doc(collection(db, 'avisos')), {
    para, tipo: 'prueba', ticket: null, tienda: null, titulo: 'Aviso de prueba',
    texto: `Si ves esto, los avisos te están llegando. Lo mandó ${nombreActor || 'el coordinador'}.`,
    prioridad: null, creado: serverTimestamp(), visto: false,
  });
  await b.commit();
}

export async function marcarAvisoVisto(id: string) {
  const b = writeBatch(db);
  b.update(doc(db, 'avisos', id), { visto: true });
  const p = b.commit();
  if (navigator.onLine) await p; else p.catch(() => {});
}
