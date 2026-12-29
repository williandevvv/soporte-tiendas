import {
  collection, doc, onSnapshot, writeBatch, serverTimestamp, query, orderBy, limit, Timestamp,
  type DocumentData, type Unsubscribe,
} from 'firebase/firestore';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { connectAuthEmulator } from 'firebase/auth';
import { db, auth, configFirebase, correoDe, USAR_EMULADORES } from '../firebase';
import type { Base, Tienda, Usuario, Rol } from '../dominio/tipos';
import { BASE_ID } from '../dominio/tipos';

// ---------- Lectura en vivo ----------

const aUsuario = (uid: string, d: DocumentData): Usuario => ({
  uid,
  usuario: d.usuario,
  nombre: d.nombre,
  iniciales: d.iniciales,
  rol: d.rol,
  activo: d.activo,
  ubicacion: {
    en: d.ubicacion?.en ?? BASE_ID,
    hacia: d.ubicacion?.hacia ?? null,
    desde: d.ubicacion?.desde instanceof Timestamp ? d.ubicacion.desde.toDate() : null,
  },
});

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

export interface Registro { id: string; actorNombre: string; accion: string; ruta: string; sobre: string; fecha: Date | null }
export const escucharAuditoria = (cb: (r: Registro[]) => void): Unsubscribe =>
  onSnapshot(query(collection(db, 'auditoria'), orderBy('fecha', 'desc'), limit(100)), (s) =>
    cb(s.docs.map((d) => {
      const x = d.data();
      const dsp = x.despues ?? {};
      const sobre = dsp.codigo ? `${dsp.codigo} ${dsp.nombre}` : dsp.nombre ?? x.ruta;
      return { id: d.id, actorNombre: x.actorNombre, accion: x.accion, ruta: x.ruta, sobre, fecha: x.fecha?.toDate?.() ?? null };
    })));

// ---------- Escritura con auditoría ----------

let nombreActor = '';
export const fijarActor = (nombre: string) => { nombreActor = nombre; };

/** Guarda un documento y su registro de auditoría en una sola operación (o se guardan los dos o ninguno). */
async function guardarConAuditoria(ruta: [string, string], datos: Record<string, unknown>, accion: string, antes: unknown) {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Tu sesión terminó. Volvé a entrar.');
  const reg = doc(collection(db, 'auditoria'));
  const b = writeBatch(db);
  b.set(reg, {
    actor: uid, actorNombre: nombreActor, accion, ruta: ruta.join('/'),
    antes: antes ?? null, despues: datos, fecha: serverTimestamp(),
  });
  b.set(doc(db, ruta[0], ruta[1]), { ...datos, auditoria: reg.id });
  await b.commit();
}

const sinUid = ({ uid: _uid, ...u }: Usuario) => u;
const ubicacionGuardable = (u: Usuario['ubicacion']) => ({
  en: u.en, hacia: u.hacia, desde: u.desde ? Timestamp.fromDate(u.desde) : null,
});

export async function guardarTienda(t: Tienda, antes: Tienda | null) {
  await guardarConAuditoria(['tiendas', t.codigo], { ...t }, antes ? 'editar tienda' : 'crear tienda', antes);
}

export async function guardarBase(b: Base, antes: Base | null) {
  await guardarConAuditoria(['config', 'base'], { ...b }, 'editar base', antes);
}

export async function actualizarUsuario(u: Usuario, antes: Usuario) {
  const d = { ...sinUid(u), ubicacion: ubicacionGuardable(u.ubicacion) };
  const accion = antes.activo !== u.activo ? (u.activo ? 'activar usuario' : 'desactivar usuario') : 'editar usuario';
  await guardarConAuditoria(['usuarios', u.uid], d, accion, { ...sinUid(antes), ubicacion: ubicacionGuardable(antes.ubicacion) });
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
      const c = await createUserWithEmailAndPassword(a2, correoDe(datos.usuario), datos.clave);
      uid = c.user.uid;
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'auth/email-already-in-use') throw new Error('Ese nombre de usuario ya existe.');
      if (code === 'auth/weak-password') throw new Error('La contraseña es muy débil.');
      throw e;
    }
    await signOut(a2);
    const u: Usuario = {
      uid, usuario: datos.usuario, nombre: datos.nombre.trim(), iniciales: datos.iniciales, rol: datos.rol,
      activo: true, ubicacion: { en: BASE_ID, hacia: null, desde: null },
    };
    await guardarConAuditoria(['usuarios', uid], { ...sinUid(u), ubicacion: ubicacionGuardable(u.ubicacion) }, 'crear usuario', null);
  } finally {
    await deleteApp(temp);
  }
}
