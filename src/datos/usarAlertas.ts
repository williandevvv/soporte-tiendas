import { useEffect, useRef } from 'react';
import type { Aviso, Usuario } from '../dominio/tipos';
import { instalada, marcarIcono, mostrarAlerta, permiso, sistema } from './alertas';
import { guardarEstadoAlertas } from './repositorio';

/**
 * Cuando llega un aviso nuevo: alerta del sistema si la app no está a la vista,
 * vibración si está a la vista, y el número sobre el ícono.
 * También guarda si esta persona tiene las alertas activas, para que lo vea el coordinador.
 */
export function useAlertas(yo: Usuario, avisos: Aviso[]) {
  const vistos = useRef<Set<string> | null>(null);

  useEffect(() => {
    marcarIcono(avisos.length);
    if (vistos.current === null) { vistos.current = new Set(avisos.map((a) => a.id)); return; } // los que ya estaban al abrir
    for (const a of avisos) {
      if (vistos.current.has(a.id)) continue;
      vistos.current.add(a.id);
      if (document.visibilityState === 'visible') navigator.vibrate?.([200, 100, 200]);
      else void mostrarAlerta(a.titulo, a.texto, a.ticket, a.id);
    }
  }, [avisos]);

  useEffect(() => {
    const actual = { permiso: permiso(), instalada: instalada(), sistema: sistema() };
    const g = yo.alertas;
    if (g && g.permiso === actual.permiso && g.instalada === actual.instalada && g.sistema === actual.sistema) return;
    void guardarEstadoAlertas(yo.uid, actual).catch(() => {});
  }, [yo.uid, yo.alertas]);
}
