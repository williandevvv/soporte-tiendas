import { useEffect, useMemo, useState } from 'react';
import { escucharBase, escucharTiendas, escucharUsuarios, escucharTicketsAbiertos, escucharMisTickets, escucharMisAvisos } from './repositorio';
import type { Aviso, Base, Ticket, Tienda, Usuario } from '../dominio/tipos';
import { BASE_INICIAL } from '../dominio/datosIniciales';
import type { Lugares } from '../dominio/distancia';

/** Tiendas y base, en vivo. Las ven todos. */
export function useLugares() {
  const [tiendas, setTiendas] = useState<Tienda[] | null>(null);
  const [base, setBase] = useState<Base | null>(null);
  useEffect(() => {
    const a = escucharTiendas(setTiendas), b = escucharBase(setBase);
    return () => { a(); b(); };
  }, []);
  const lugares: Lugares = useMemo(() => ({
    base: base ?? BASE_INICIAL,
    tiendas: new Map((tiendas ?? []).map((t) => [t.codigo, t])),
  }), [tiendas, base]);
  return { tiendas, base, baseGuardada: base, lugares, cargando: tiendas === null };
}

/** Todos los usuarios, en vivo. Solo el coordinador tiene permiso. */
export function useUsuarios() {
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  useEffect(() => escucharUsuarios(setUsuarios), []);
  return usuarios;
}


/** Coordinador: todos los tickets abiertos, en vivo. */
export function useTicketsAbiertos() {
  const [t, setT] = useState<Ticket[]>([]);
  useEffect(() => escucharTicketsAbiertos(setT), []);
  return t;
}

/** Técnico: sus tickets abiertos, en vivo. */
export function useMisTickets(uid: string) {
  const [t, setT] = useState<Ticket[] | null>(null);
  useEffect(() => escucharMisTickets(uid, setT), [uid]);
  return t;
}

export function useMisAvisos(uid: string) {
  const [a, setA] = useState<Aviso[]>([]);
  useEffect(() => escucharMisAvisos(uid, setA), [uid]);
  return a;
}
