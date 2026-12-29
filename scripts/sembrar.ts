/**
 * Carga la base, las 21 tiendas y crea al primer coordinador.
 * Se puede correr varias veces: lo que ya existe no se toca.
 *
 *   npm run sembrar:local   → en los emuladores de tu compu (también crea técnicos de prueba)
 *   npm run sembrar         → en el proyecto real (necesita la llave de cuenta de servicio en .env)
 */
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { BASE_INICIAL, TIENDAS_INICIALES } from '../src/dominio/datosIniciales.ts';
import { validarUsuario } from '../src/dominio/validar.ts';

const local = process.argv.includes('--local');
const dominio = process.env.VITE_DOMINIO_USUARIOS || 'soporte-tiendas.local';

if (local) {
  process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
  process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099';
  initializeApp({ projectId: 'demo-soporte' });
} else {
  if (!process.env.VITE_FIREBASE_PROJECT_ID) throw new Error('Falta VITE_FIREBASE_PROJECT_ID en .env');
  initializeApp({ credential: applicationDefault(), projectId: process.env.VITE_FIREBASE_PROJECT_ID });
}

const db = getFirestore();
const auth = getAuth();

async function registro(ruta: string, accion: string, despues: unknown) {
  const ref = db.collection('auditoria').doc();
  await ref.set({ actor: 'sistema', actorNombre: 'Carga inicial', accion, rutas: [ruta], antes: null, despues, fecha: FieldValue.serverTimestamp() });
  return ref.id;
}

async function crearPersona(usuario: string, nombre: string, iniciales: string, rol: 'coordinador' | 'tecnico', clave: string) {
  const e = validarUsuario({ usuario, nombre, iniciales, rol, clave }, true);
  if (Object.keys(e).length) throw new Error(`Datos inválidos para ${usuario}: ${Object.values(e).join(' ')}`);
  let uid: string;
  try {
    uid = (await auth.getUserByEmail(`${usuario}@${dominio}`)).uid;
    console.log(`  · ${usuario} ya existía`);
  } catch {
    uid = (await auth.createUser({ email: `${usuario}@${dominio}`, password: clave, displayName: nombre })).uid;
    console.log(`  + ${usuario} creado (${rol})`);
  }
  const ref = db.collection('usuarios').doc(uid);
  if (!(await ref.get()).exists) {
    const datos = { usuario, nombre, iniciales, rol, activo: true, ubicacion: { en: 'base', hacia: null, desde: null, visita: null } };
    await ref.set({ ...datos, auditoria: await registro(`usuarios/${uid}`, 'crear usuario', datos) });
  }
}

async function main() {
  console.log(local ? 'Sembrando en los emuladores locales…' : `Sembrando en el proyecto ${process.env.VITE_FIREBASE_PROJECT_ID}…`);

  const base = db.collection('config').doc('base');
  if (!(await base.get()).exists) {
    await base.set({ ...BASE_INICIAL, auditoria: await registro('config/base', 'crear base', BASE_INICIAL) });
    console.log('  + base');
  }

  let nuevas = 0;
  for (const t of TIENDAS_INICIALES) {
    const ref = db.collection('tiendas').doc(t.codigo);
    if ((await ref.get()).exists) continue;
    await ref.set({ ...t, auditoria: await registro(`tiendas/${t.codigo}`, 'crear tienda', t) });
    nuevas++;
  }
  console.log(`  + ${nuevas} tiendas nuevas (${TIENDAS_INICIALES.length - nuevas} ya existían)`);

  const hayCoord = !(await db.collection('usuarios').where('rol', '==', 'coordinador').limit(1).get()).empty;
  if (!hayCoord) {
    const clave = process.env.COORD_CLAVE || (local ? 'cambiar123' : '');
    if (!clave) throw new Error('Escribí COORD_CLAVE en .env (mínimo 8 caracteres) para crear al coordinador.');
    await crearPersona(process.env.COORD_USUARIO || 'coordinador', process.env.COORD_NOMBRE || 'Coordinador',
      process.env.COORD_INICIALES || 'CO', 'coordinador', clave);
    if (local && !process.env.COORD_CLAVE) console.log('  Contraseña del coordinador de prueba: cambiar123');
  }

  if (local) {
    // Técnicos de prueba, solo en tu compu. En el proyecto real los crea el coordinador desde la app.
    const prueba: [string, string, string][] = [
      ['tecnico1', 'Técnico Uno', 'TU'], ['tecnico2', 'Técnico Dos', 'TD'], ['tecnico3', 'Técnico Tres', 'TT'],
    ];
    for (const [u, n, i] of prueba) await crearPersona(u, n, i, 'tecnico', 'prueba123');
    console.log('  Técnicos de prueba: tecnico1, tecnico2, tecnico3 (contraseña: prueba123)');
  }
  console.log('Listo.');
}

main().catch((e) => { console.error('Error:', e.message ?? e); process.exit(1); });
