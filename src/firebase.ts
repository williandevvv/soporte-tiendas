import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';

const env = import.meta.env;
export const USAR_EMULADORES = env.VITE_USAR_EMULADORES === 'true';

export const configFirebase: FirebaseOptions = USAR_EMULADORES
  ? { apiKey: 'demo-clave', authDomain: 'demo-soporte.firebaseapp.com', projectId: 'demo-soporte', appId: 'demo' }
  : {
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      appId: env.VITE_FIREBASE_APP_ID,
    };

export const app = initializeApp(configFirebase);
export const auth = getAuth(app);
export const db = getFirestore(app);

if (USAR_EMULADORES) {
  const host = location.hostname || 'localhost';
  connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, host, 8080);
}

const DOMINIO = env.VITE_DOMINIO_USUARIOS || 'soporte-tiendas.local';
/** Firebase pide un correo; convertimos el usuario ("carlos.m") en uno interno. No se le manda nada. */
export const correoDe = (usuario: string) => `${usuario.trim().toLowerCase()}@${DOMINIO}`;
