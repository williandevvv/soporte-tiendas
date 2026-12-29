import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth';
import { auth, correoDe } from './firebase';
import { escucharUsuario, fijarActor } from './datos/repositorio';
import type { Usuario } from './dominio/tipos';

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'fuera' }
  | { tipo: 'sinPermiso'; motivo: string }
  | { tipo: 'dentro'; cuenta: User; yo: Usuario };

const Ctx = createContext<Estado>({ tipo: 'cargando' });
export const useSesion = () => useContext(Ctx);

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });

  useEffect(() => {
    let dejarPerfil: (() => void) | undefined;
    const dejar = onAuthStateChanged(auth, (cuenta) => {
      dejarPerfil?.();
      dejarPerfil = undefined;
      if (!cuenta) { setEstado({ tipo: 'fuera' }); return; }
      setEstado({ tipo: 'cargando' });
      dejarPerfil = escucharUsuario(
        cuenta.uid,
        (yo) => {
          if (!yo) setEstado({ tipo: 'sinPermiso', motivo: 'Tu cuenta no tiene perfil. Pedile al coordinador que la revise.' });
          else if (!yo.activo) setEstado({ tipo: 'sinPermiso', motivo: 'Tu cuenta está desactivada. Hablá con el coordinador.' });
          else { fijarActor(yo.nombre); setEstado({ tipo: 'dentro', cuenta, yo }); }
        },
        () => setEstado({ tipo: 'sinPermiso', motivo: 'Tu cuenta no tiene acceso. Hablá con el coordinador.' }),
      );
    });
    return () => { dejar(); dejarPerfil?.(); };
  }, []);

  return <Ctx.Provider value={estado}>{children}</Ctx.Provider>;
}

export async function entrar(usuario: string, clave: string): Promise<string | null> {
  try {
    await signInWithEmailAndPassword(auth, correoDe(usuario), clave);
    return null;
  } catch (e) {
    const code = (e as { code?: string }).code ?? '';
    if (code === 'auth/too-many-requests') return 'Demasiados intentos. Esperá unos minutos y probá de nuevo.';
    if (code === 'auth/network-request-failed') return 'No hay conexión. Revisá tu señal.';
    if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email'].includes(code))
      return 'Usuario o contraseña incorrectos.';
    if (code === 'auth/user-disabled') return 'Tu cuenta está desactivada.';
    return 'No se pudo entrar. Probá de nuevo.';
  }
}

export const salir = () => signOut(auth);
