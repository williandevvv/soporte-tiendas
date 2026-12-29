/**
 * Pruebas de permisos contra el emulador de Firestore.
 * Se corren con:  npm run test:reglas   (necesita Java instalado)
 */
import { readFileSync } from 'node:fs';
import { describe, it, beforeAll, beforeEach, afterAll } from 'vitest';
import {
  initializeTestEnvironment, assertFails, assertSucceeds, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, setDoc, writeBatch, serverTimestamp, deleteDoc, updateDoc, type Firestore } from 'firebase/firestore';

let env: RulesTestEnvironment;

const ubic = { en: 'base', hacia: null, desde: null };
const perfil = (usuario: string, rol: string, activo = true) => ({ usuario, nombre: usuario, iniciales: 'XX', rol, activo, ubicacion: ubic, auditoria: 'semilla' });
const tienda = { codigo: 'T38', nombre: 'Ciudad Satélite', ciudad: 'San Pedro Sula', direccion: 'Bulevar del Este', lat: 15.49, lng: -87.98, activa: true };

/** Escribe un documento junto con su registro de auditoría, como lo hace la app. */
function conAuditoria(db: Firestore, uid: string, ruta: string, datos: Record<string, unknown>, opciones: { rutaAud?: string; actor?: string } = {}) {
  const reg = doc(collection(db, 'auditoria'));
  const b = writeBatch(db);
  b.set(reg, { actor: opciones.actor ?? uid, actorNombre: uid, accion: 'prueba', ruta: opciones.rutaAud ?? ruta, antes: null, despues: datos, fecha: serverTimestamp() });
  const [c, id] = ruta.split('/');
  b.set(doc(db, c, id), { ...datos, auditoria: reg.id });
  return b.commit();
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-soporte',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore() as unknown as Firestore;
    await setDoc(doc(db, 'usuarios/coord'), perfil('coord', 'coordinador'));
    await setDoc(doc(db, 'usuarios/ana'), perfil('ana', 'tecnico'));
    await setDoc(doc(db, 'usuarios/beto'), perfil('beto', 'tecnico'));
    await setDoc(doc(db, 'usuarios/viejo'), perfil('viejo', 'tecnico', false));
    await setDoc(doc(db, 'tiendas/T38'), { ...tienda, auditoria: 'semilla' });
    await setDoc(doc(db, 'auditoria/semilla'), { actor: 'sistema', ruta: 'x', accion: 'semilla' });
  });
});

// El entorno de pruebas devuelve el tipo "compat"; es compatible con las funciones modulares.
const como = (uid: string | null) =>
  (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore() as unknown as Firestore;

describe('sin sesión o sin perfil', () => {
  it('nadie sin sesión lee tiendas ni usuarios', async () => {
    await assertFails(getDoc(doc(como(null), 'tiendas/T38')));
    await assertFails(getDoc(doc(como(null), 'usuarios/ana')));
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

describe('técnico', () => {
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
  it('no puede crear ni cambiar tiendas', async () => {
    await assertFails(conAuditoria(como('ana'), 'ana', 'tiendas/T99', { ...tienda, codigo: 'T99' }));
    await assertFails(conAuditoria(como('ana'), 'ana', 'tiendas/T38', { ...tienda, nombre: 'Otra' }));
  });
  it('no lee el registro de cambios', async () => {
    await assertFails(getDocs(collection(como('ana'), 'auditoria')));
  });
});

describe('coordinador', () => {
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
  it('crea técnicos y los desactiva', async () => {
    await assertSucceeds(conAuditoria(como('coord'), 'coord', 'usuarios/nuevo', perfil('nuevo', 'tecnico')));
    await assertSucceeds(conAuditoria(como('coord'), 'coord', 'usuarios/ana', perfil('ana', 'tecnico', false)));
  });
  it('no puede cambiar el nombre de usuario de alguien', async () => {
    await assertFails(conAuditoria(como('coord'), 'coord', 'usuarios/ana', perfil('ana2', 'tecnico')));
  });
  it('no puede desactivarse ni quitarse el rol a sí mismo', async () => {
    await assertFails(conAuditoria(como('coord'), 'coord', 'usuarios/coord', perfil('coord', 'coordinador', false)));
    await assertFails(conAuditoria(como('coord'), 'coord', 'usuarios/coord', perfil('coord', 'tecnico')));
  });
  it('nadie borra tiendas, usuarios ni registros', async () => {
    const db = como('coord');
    await assertFails(deleteDoc(doc(db, 'tiendas/T38')));
    await assertFails(deleteDoc(doc(db, 'usuarios/ana')));
    await assertFails(deleteDoc(doc(db, 'auditoria/semilla')));
    await assertFails(updateDoc(doc(db, 'auditoria/semilla'), { accion: 'cambiado' }));
  });
});
