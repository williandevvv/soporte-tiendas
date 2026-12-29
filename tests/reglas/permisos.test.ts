/**
 * Pruebas de permisos contra el emulador de Firestore.
 * Se corren con:  npm run test:reglas   (necesita Java 25)
 */
import { readFileSync } from 'node:fs';
import { describe, it, beforeAll, beforeEach, afterAll } from 'vitest';
import {
  initializeTestEnvironment, assertFails, assertSucceeds, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  doc, getDoc, getDocs, collection, setDoc, writeBatch, serverTimestamp, deleteDoc, updateDoc, query, where, Timestamp,
  type Firestore,
} from 'firebase/firestore';

let env: RulesTestEnvironment;

const ubic = { en: 'base', hacia: null, desde: null, visita: null };
const perfil = (usuario: string, rol: string, activo = true) => ({ usuario, nombre: usuario, iniciales: 'XX', rol, activo, ubicacion: ubic, auditoria: 'semilla' });
const tienda = { codigo: 'T38', nombre: 'Ciudad Satélite', ciudad: 'San Pedro Sula', direccion: 'Bulevar del Este', lat: 15.49, lng: -87.98, activa: true };
const hace = (min: number) => Timestamp.fromMillis(Date.now() - min * 60000);
const asig = (estado: string) => ({ estado, hora: hace(10), nota: null, foto: false });
const ticketBase = (tecnicos: Record<string, string>) => ({
  tipo: 'ticket', numero: '10482', tienda: 'T38', problema: 'Caja 4 no imprime', prioridad: 'Alta', estado: 'abierto',
  tecnicos: Object.keys(tecnicos), asignaciones: Object.fromEntries(Object.entries(tecnicos).map(([u, e]) => [u, asig(e)])),
  pendientes: Object.values(tecnicos).filter((e) => e !== 'Terminó').length, notas: '', creado: hace(60), cerrado: null,
});

/** Escribe un documento completo junto con su registro de auditoría, como lo hace la app. */
function conAuditoria(db: Firestore, uid: string, ruta: string, datos: Record<string, unknown>, op: { rutaAud?: string; actor?: string } = {}) {
  const reg = doc(collection(db, 'auditoria'));
  const b = writeBatch(db);
  b.set(reg, { actor: op.actor ?? uid, actorNombre: uid, accion: 'prueba', rutas: [op.rutaAud ?? ruta], antes: null, despues: null, fecha: serverTimestamp() });
  b.set(doc(db, ruta), { ...datos, auditoria: reg.id });
  return b.commit();
}
/** Cambia solo algunos campos, con su registro (lo que hace el técnico). */
function actualizarCon(db: Firestore, uid: string, ruta: string, campos: Record<string, unknown>) {
  const reg = doc(collection(db, 'auditoria'));
  const b = writeBatch(db);
  b.set(reg, { actor: uid, actorNombre: uid, accion: 'prueba', rutas: [ruta], antes: null, despues: null, fecha: serverTimestamp(), toque: Timestamp.now() });
  b.update(doc(db, ruta), { ...campos, auditoria: reg.id });
  return b.commit();
}
const paso = (estado: string, extra: Record<string, unknown> = {}, uid = 'ana') => ({
  [`asignaciones.${uid}`]: { estado, hora: Timestamp.now(), nota: null, foto: false, ...extra },
  actualizado: serverTimestamp(),
});

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-soporte',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(() => env.cleanup());

const sembrar = (fn: (db: Firestore) => Promise<unknown>) =>
  env.withSecurityRulesDisabled(async (c) => { await fn(c.firestore() as unknown as Firestore); });

beforeEach(async () => {
  await env.clearFirestore();
  await sembrar(async (db) => {
    await setDoc(doc(db, 'usuarios/coord'), perfil('coord', 'coordinador'));
    await setDoc(doc(db, 'usuarios/ana'), perfil('ana', 'tecnico'));
    await setDoc(doc(db, 'usuarios/beto'), perfil('beto', 'tecnico'));
    await setDoc(doc(db, 'usuarios/viejo'), perfil('viejo', 'tecnico', false));
    await setDoc(doc(db, 'tiendas/T38'), { ...tienda, auditoria: 'semilla' });
    await setDoc(doc(db, 'auditoria/semilla'), { actor: 'sistema', rutas: ['x'], accion: 'semilla' });
  });
});

// El entorno de pruebas devuelve el tipo "compat"; es compatible con las funciones modulares.
const como = (uid: string | null) =>
  (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore() as unknown as Firestore;

describe('sin sesión o sin perfil', () => {
  it('nadie sin sesión lee tiendas, usuarios ni tickets', async () => {
    await assertFails(getDoc(doc(como(null), 'tiendas/T38')));
    await assertFails(getDoc(doc(como(null), 'usuarios/ana')));
    await assertFails(getDocs(collection(como(null), 'tickets')));
  });
  it('una cuenta registrada por su cuenta (sin perfil) no ve nada', async () => {
    await assertFails(getDoc(doc(como('intruso'), 'tiendas/T38')));
    await assertFails(conAuditoria(como('intruso'), 'intruso', 'usuarios/intruso', perfil('intruso', 'coordinador')));
  });
  it('un usuario desactivado no ve nada', async () => {
    await assertFails(getDoc(doc(como('viejo'), 'tiendas/T38')));
    await assertFails(getDoc(doc(como('viejo'), 'usuarios/viejo')));
  });
});

describe('técnico: personal y tiendas', () => {
  it('ve las tiendas y su propio perfil', async () => {
    await assertSucceeds(getDoc(doc(como('ana'), 'tiendas/T38')));
    await assertSucceeds(getDoc(doc(como('ana'), 'usuarios/ana')));
  });
  it('no ve el perfil de otro técnico ni la lista de usuarios', async () => {
    await assertFails(getDoc(doc(como('ana'), 'usuarios/beto')));
    await assertFails(getDocs(collection(como('ana'), 'usuarios')));
  });
  it('no puede hacerse coordinador ni cambiar a otro', async () => {
    await assertFails(conAuditoria(como('ana'), 'ana', 'usuarios/ana', perfil('ana', 'coordinador')));
    await assertFails(conAuditoria(como('ana'), 'ana', 'usuarios/beto', perfil('beto', 'tecnico', false)));
  });
  it('marca su propia ubicación, pero no la de otro', async () => {
    await assertSucceeds(actualizarCon(como('ana'), 'ana', 'usuarios/ana', { ubicacion: { en: 'T38', hacia: null, desde: Timestamp.now(), visita: 'v1' } }));
    await assertFails(actualizarCon(como('ana'), 'ana', 'usuarios/beto', { ubicacion: { en: 'T38', hacia: null, desde: Timestamp.now(), visita: null } }));
  });
  it('no puede marcar una hora del futuro ni de hace más de una semana', async () => {
    const futuro = Timestamp.fromMillis(Date.now() + 3600000), vieja = Timestamp.fromMillis(Date.now() - 8 * 86400000);
    await assertFails(actualizarCon(como('ana'), 'ana', 'usuarios/ana', { ubicacion: { en: 'T38', hacia: null, desde: futuro, visita: null } }));
    await assertFails(actualizarCon(como('ana'), 'ana', 'usuarios/ana', { ubicacion: { en: 'T38', hacia: null, desde: vieja, visita: null } }));
  });
  it('no puede cambiarse el rol aunque lo meta junto con su ubicación', async () => {
    await assertFails(actualizarCon(como('ana'), 'ana', 'usuarios/ana', { rol: 'coordinador', ubicacion: { en: 'T38', hacia: null, desde: Timestamp.now(), visita: null } }));
  });
  it('no puede crear ni cambiar tiendas', async () => {
    await assertFails(conAuditoria(como('ana'), 'ana', 'tiendas/T99', { ...tienda, codigo: 'T99' }));
    await assertFails(conAuditoria(como('ana'), 'ana', 'tiendas/T38', { ...tienda, nombre: 'Otra' }));
  });
  it('no lee el registro de cambios', async () => {
    await assertFails(getDocs(collection(como('ana'), 'auditoria')));
  });
});

describe('coordinador: personal y tiendas', () => {
  it('ve a todos los usuarios', async () => {
    await assertSucceeds(getDocs(collection(como('coord'), 'usuarios')));
  });
  it('crea y edita tiendas con su registro de auditoría', async () => {
    await assertSucceeds(conAuditoria(como('coord'), 'coord', 'tiendas/T99', { ...tienda, codigo: 'T99' }));
    await assertSucceeds(conAuditoria(como('coord'), 'coord', 'tiendas/T38', { ...tienda, activa: false }));
  });
  it('no puede guardar sin registro de auditoría, ni con uno ajeno o reutilizado', async () => {
    const db = como('coord');
    await assertFails(setDoc(doc(db, 'tiendas/T38'), { ...tienda, nombre: 'Sin registro' }));
    await assertFails(setDoc(doc(db, 'tiendas/T38'), { ...tienda, auditoria: 'semilla' }));
    await assertFails(conAuditoria(db, 'coord', 'tiendas/T38', tienda, { rutaAud: 'tiendas/T21' }));
    await assertFails(conAuditoria(db, 'coord', 'tiendas/T38', tienda, { actor: 'ana' }));
  });
  it('los datos inválidos se rechazan en el servidor', async () => {
    const db = como('coord');
    await assertFails(conAuditoria(db, 'coord', 'tiendas/T38', { ...tienda, lat: 40 }));
    await assertFails(conAuditoria(db, 'coord', 'tiendas/T40', { ...tienda, codigo: 'T41' }));
    await assertFails(conAuditoria(db, 'coord', 'tiendas/T38', { ...tienda, extra: 'campo' }));
    await assertFails(conAuditoria(db, 'coord', 'usuarios/nuevo', perfil('nuevo', 'jefe')));
  });
  it('crea técnicos y los desactiva, pero no le cambia el usuario a nadie', async () => {
    await assertSucceeds(conAuditoria(como('coord'), 'coord', 'usuarios/nuevo', perfil('nuevo', 'tecnico')));
    await assertSucceeds(conAuditoria(como('coord'), 'coord', 'usuarios/ana', perfil('ana', 'tecnico', false)));
    await assertFails(conAuditoria(como('coord'), 'coord', 'usuarios/beto', perfil('beto2', 'tecnico')));
  });
  it('no puede desactivarse ni quitarse el rol a sí mismo', async () => {
    await assertFails(conAuditoria(como('coord'), 'coord', 'usuarios/coord', perfil('coord', 'coordinador', false)));
    await assertFails(conAuditoria(como('coord'), 'coord', 'usuarios/coord', perfil('coord', 'tecnico')));
  });
  it('nadie borra tiendas, usuarios, tickets ni registros', async () => {
    await sembrar((db) => setDoc(doc(db, 'tickets/10482'), { ...ticketBase({ ana: 'Avisado' }), actualizado: hace(1), auditoria: 'semilla' }));
    const db = como('coord');
    await assertFails(deleteDoc(doc(db, 'tiendas/T38')));
    await assertFails(deleteDoc(doc(db, 'usuarios/ana')));
    await assertFails(deleteDoc(doc(db, 'tickets/10482')));
    await assertFails(deleteDoc(doc(db, 'auditoria/semilla')));
    await assertFails(updateDoc(doc(db, 'auditoria/semilla'), { accion: 'cambiado' }));
  });
});

describe('tickets: asignación', () => {
  const nuevo = (t: Record<string, string>) => ({ ...ticketBase(t), actualizado: serverTimestamp() });

  it('el coordinador crea un ticket y lo asigna a dos técnicos', async () => {
    await assertSucceeds(conAuditoria(como('coord'), 'coord', 'tickets/10482', nuevo({ ana: 'Avisado', beto: 'Avisado' })));
  });
  it('el número de Aranda es el identificador: no se puede guardar con otro id', async () => {
    await assertFails(conAuditoria(como('coord'), 'coord', 'tickets/99999', nuevo({ ana: 'Avisado' })));
  });
  it('rechaza prioridad o tienda inválida, y técnicos que no cuadran con las asignaciones', async () => {
    const db = como('coord');
    await assertFails(conAuditoria(db, 'coord', 'tickets/10482', { ...nuevo({}), prioridad: 'Urgente' }));
    await assertFails(conAuditoria(db, 'coord', 'tickets/10482', { ...nuevo({}), tienda: 'T77' }));
    await assertFails(conAuditoria(db, 'coord', 'tickets/10482', { ...nuevo({ ana: 'Avisado' }), tecnicos: ['ana', 'beto'] }));
  });
  it('un técnico no puede crear tickets ni asignarse uno', async () => {
    await assertFails(conAuditoria(como('ana'), 'ana', 'tickets/10482', nuevo({ ana: 'Avisado' })));
  });
  it('el coordinador manda avisos; nadie más', async () => {
    const aviso = { para: 'ana', tipo: 'asignado', ticket: '10482', tienda: 'T38', titulo: 'Te toca ir a T38', texto: 'Caja 4', prioridad: 'Alta', creado: serverTimestamp(), visto: false };
    await assertSucceeds(setDoc(doc(como('coord'), 'avisos/a1'), aviso));
    await assertFails(setDoc(doc(como('beto'), 'avisos/a2'), aviso));
  });
  it('cada técnico lee solo sus avisos y solo puede marcarlos como vistos', async () => {
    await sembrar((db) => setDoc(doc(db, 'avisos/a1'), { para: 'ana', tipo: 'asignado', ticket: '1', tienda: 'T38', titulo: 't', texto: '', prioridad: null, creado: hace(1), visto: false }));
    await assertSucceeds(getDoc(doc(como('ana'), 'avisos/a1')));
    await assertFails(getDoc(doc(como('beto'), 'avisos/a1')));
    await assertFails(updateDoc(doc(como('ana'), 'avisos/a1'), { titulo: 'otro' }));
    await assertSucceeds(updateDoc(doc(como('ana'), 'avisos/a1'), { visto: true }));
  });
});

describe('tickets: lo que puede hacer el técnico', () => {
  beforeEach(() => sembrar((db) => setDoc(doc(db, 'tickets/10482'), { ...ticketBase({ ana: 'Avisado', beto: 'Avisado' }), actualizado: hace(1), auditoria: 'semilla' })));

  it('ve su ticket, pero no los de otros', async () => {
    await sembrar((db) => setDoc(doc(db, 'tickets/20000'), { ...ticketBase({ beto: 'Avisado' }), numero: '20000', actualizado: hace(1), auditoria: 'semilla' }));
    await assertSucceeds(getDoc(doc(como('ana'), 'tickets/10482')));
    await assertFails(getDoc(doc(como('ana'), 'tickets/20000')));
    await assertSucceeds(getDocs(query(collection(como('ana'), 'tickets'), where('tecnicos', 'array-contains', 'ana'), where('estado', '==', 'abierto'))));
    await assertFails(getDocs(collection(como('ana'), 'tickets')));
  });
  it('avanza su estado: Visto → En camino → Llegó → Terminó', async () => {
    const db = como('ana');
    await assertSucceeds(actualizarCon(db, 'ana', 'tickets/10482', paso('Visto')));
    await assertSucceeds(actualizarCon(db, 'ana', 'tickets/10482', paso('En camino')));
    await assertSucceeds(actualizarCon(db, 'ana', 'tickets/10482', paso('Llegó')));
    await assertSucceeds(actualizarCon(db, 'ana', 'tickets/10482', { ...paso('Terminó', { nota: 'Cambié el cable', foto: true }), pendientes: 1 }));
  });
  it('no puede saltar a "Terminó" sin haber llegado, ni volver atrás después de terminar', async () => {
    const db = como('ana');
    await assertFails(actualizarCon(db, 'ana', 'tickets/10482', { ...paso('Terminó'), pendientes: 1 }));
    await assertSucceeds(actualizarCon(db, 'ana', 'tickets/10482', paso('Llegó')));
    await assertFails(actualizarCon(db, 'ana', 'tickets/10482', paso('En camino')));
    await assertSucceeds(actualizarCon(db, 'ana', 'tickets/10482', { ...paso('Terminó'), pendientes: 1 }));
    await assertFails(actualizarCon(db, 'ana', 'tickets/10482', paso('Visto')));
  });
  it('no puede cambiar el estado de otro técnico', async () => {
    await assertFails(actualizarCon(como('ana'), 'ana', 'tickets/10482', paso('Visto', {}, 'beto')));
  });
  it('no puede cambiar el problema, la prioridad ni los técnicos', async () => {
    const db = como('ana');
    await assertFails(actualizarCon(db, 'ana', 'tickets/10482', { ...paso('Visto'), prioridad: 'Baja' }));
    await assertFails(actualizarCon(db, 'ana', 'tickets/10482', { ...paso('Visto'), tecnicos: ['ana'] }));
    await assertFails(actualizarCon(db, 'ana', 'tickets/10482', { ...paso('Visto'), problema: 'Otro' }));
  });
  it('la cuenta de pendientes tiene que cuadrar; el último en terminar cierra el ticket', async () => {
    await sembrar((db) => updateDoc(doc(db, 'tickets/10482'), { 'asignaciones.ana': asig('Llegó'), 'asignaciones.beto': asig('Terminó'), pendientes: 1 }));
    const db = como('ana');
    await assertFails(actualizarCon(db, 'ana', 'tickets/10482', { ...paso('Terminó'), pendientes: 1 }));
    await assertFails(actualizarCon(db, 'ana', 'tickets/10482', { ...paso('Terminó'), pendientes: 0 })); // falta cerrar
    await assertSucceeds(actualizarCon(db, 'ana', 'tickets/10482', { ...paso('Terminó'), pendientes: 0, estado: 'resuelto', cerrado: serverTimestamp() }));
  });
  it('no puede tocar un ticket cancelado', async () => {
    await sembrar((db) => updateDoc(doc(db, 'tickets/10482'), { estado: 'cancelado' }));
    await assertFails(actualizarCon(como('ana'), 'ana', 'tickets/10482', paso('Visto')));
  });
  it('la hora que manda el teléfono puede venir atrasada (sin señal), pero no del futuro', async () => {
    const db = como('ana');
    await assertSucceeds(actualizarCon(db, 'ana', 'tickets/10482', { 'asignaciones.ana': { ...asig('Visto'), hora: hace(90) }, actualizado: serverTimestamp() }));
    await assertFails(actualizarCon(db, 'ana', 'tickets/10482', { 'asignaciones.ana': { ...asig('En camino'), hora: Timestamp.fromMillis(Date.now() + 3600000) }, actualizado: serverTimestamp() }));
  });
});

describe('visitas y fotos', () => {
  const visita = (tecnico: string) => ({ tecnico, tienda: 'T38', motivo: 'Visita por su cuenta', tickets: [], salida: null, llegada: Timestamp.now(), fin: null });

  it('cada técnico registra sus visitas; no las de otros', async () => {
    await assertSucceeds(conAuditoria(como('ana'), 'ana', 'visitas/v1', visita('ana')));
    await assertFails(conAuditoria(como('ana'), 'ana', 'visitas/v2', visita('beto')));
  });
  it('la hora de llegada, una vez puesta, no se cambia', async () => {
    await assertSucceeds(conAuditoria(como('ana'), 'ana', 'visitas/v1', visita('ana')));
    await assertSucceeds(actualizarCon(como('ana'), 'ana', 'visitas/v1', { fin: Timestamp.now() }));
    await assertFails(actualizarCon(como('ana'), 'ana', 'visitas/v1', { llegada: hace(30) }));
    await assertFails(actualizarCon(como('ana'), 'ana', 'visitas/v1', { fin: hace(5) }));
  });
  it('el coordinador ve todas las visitas; el técnico solo las suyas', async () => {
    await sembrar((db) => setDoc(doc(db, 'visitas/vb'), { ...visita('beto'), auditoria: 'semilla' }));
    await assertSucceeds(getDoc(doc(como('coord'), 'visitas/vb')));
    await assertFails(getDoc(doc(como('ana'), 'visitas/vb')));
  });
  it('solo sube foto de un ticket donde está asignado', async () => {
    await sembrar((db) => setDoc(doc(db, 'tickets/10482'), { ...ticketBase({ ana: 'Llegó' }), actualizado: hace(1), auditoria: 'semilla' }));
    const foto = (tecnico: string) => ({ ticket: '10482', tecnico, datos: 'data:image/jpeg;base64,AAAA', creado: serverTimestamp() });
    await assertSucceeds(setDoc(doc(como('ana'), 'fotos/10482_ana'), foto('ana')));
    await assertFails(setDoc(doc(como('beto'), 'fotos/10482_beto'), foto('beto')));
    await assertFails(getDoc(doc(como('beto'), 'fotos/10482_ana')));
  });
});

describe('estado de las alertas', () => {
  const alertas = { permiso: 'granted', instalada: true, sistema: 'Android', fecha: Timestamp.now() };
  it('cada quien guarda el estado de sus alertas, pero no el de otro', async () => {
    await assertSucceeds(actualizarCon(como('ana'), 'ana', 'usuarios/ana', { alertas }));
    await assertFails(actualizarCon(como('ana'), 'ana', 'usuarios/beto', { alertas }));
  });
  it('rechaza valores raros en el estado de alertas', async () => {
    await assertFails(actualizarCon(como('ana'), 'ana', 'usuarios/ana', { alertas: { ...alertas, permiso: 'siempre' } }));
    await assertFails(actualizarCon(como('ana'), 'ana', 'usuarios/ana', { alertas: { ...alertas, extra: 1 } }));
  });
  it('el coordinador puede mandar un aviso de prueba', async () => {
    await assertSucceeds(setDoc(doc(como('coord'), 'avisos/p1'), { para: 'ana', tipo: 'prueba', ticket: null, tienda: null, titulo: 'Aviso de prueba', texto: 'Hola', prioridad: null, creado: serverTimestamp(), visto: false }));
  });
});
