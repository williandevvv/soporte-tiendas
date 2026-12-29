/**
 * App instalable y alertas del sistema, SIN notificaciones push.
 * Las alertas salen mientras la app está abierta o en segundo plano reciente.
 * Si la app está cerrada del todo, el aviso se ve al abrirla.
 */
import { registerSW } from 'virtual:pwa-register';

export type Sistema = 'iPhone' | 'Android' | 'Windows' | 'Mac' | 'Otro';

export function sistema(): Sistema {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'iPhone';
  if (/Android/i.test(ua)) return 'Android';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Mac/i.test(ua)) return 'Mac';
  return 'Otro';
}

/** ¿Se abrió desde el ícono de la pantalla de inicio? */
export const instalada = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** En iPhone las alertas solo existen si la app se abrió desde el ícono (iOS 16.4 o más nuevo). */
export const alertasDisponibles = () => 'Notification' in window && 'serviceWorker' in navigator;

export const permiso = (): 'granted' | 'denied' | 'default' | 'no-disponible' =>
  alertasDisponibles() ? Notification.permission : 'no-disponible';

// ---------- Service worker ----------

let actualizar: ((recargar?: boolean) => Promise<void>) | null = null;
const oyentesVersion = new Set<() => void>();
export const onNuevaVersion = (fn: () => void) => { oyentesVersion.add(fn); return () => oyentesVersion.delete(fn); };
export const aplicarNuevaVersion = () => actualizar?.(true);

export function iniciarServiceWorker() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  actualizar = registerSW({
    onNeedRefresh: () => oyentesVersion.forEach((f) => f()),
    onRegisteredSW: (_url, reg) => { if (reg) setInterval(() => reg.update(), 60 * 60 * 1000); },
  });
}

// ---------- Permiso y alertas ----------

/** Pide el permiso. Solo se llama cuando la persona toca el botón. */
export async function pedirPermiso(): Promise<'granted' | 'denied' | 'default' | 'no-disponible'> {
  if (!alertasDisponibles()) return 'no-disponible';
  return Notification.requestPermission();
}

/** Muestra una alerta del sistema. Al tocarla se abre la app en ese ticket. */
export async function mostrarAlerta(titulo: string, cuerpo: string, ticket: string | null, etiqueta: string) {
  if (permiso() !== 'granted') return false;
  const url = `${import.meta.env.BASE_URL}${ticket ? `?ticket=${encodeURIComponent(ticket)}` : ''}`;
  const opciones: NotificationOptions = { body: cuerpo, tag: etiqueta, icon: `${import.meta.env.BASE_URL}icono-192.png`, badge: `${import.meta.env.BASE_URL}icono-192.png`, data: { url } };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) { await reg.showNotification(titulo, opciones); return true; }
    new Notification(titulo, opciones);
    return true;
  } catch { return false; }
}

/** Número sobre el ícono de la app (Android, y iPhone instalada). */
export function marcarIcono(n: number) {
  const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  try { (n ? nav.setAppBadge?.(n) : nav.clearAppBadge?.())?.catch(() => {}); } catch { /* no soportado */ }
}

/** Cuando se toca una alerta y la app ya estaba abierta, el service worker manda a qué ticket ir. */
export function alAbrirDesdeAlerta(fn: (ticket: string | null) => void) {
  const leer = (url: string) => new URL(url, location.href).searchParams.get('ticket');
  const h = (e: MessageEvent) => { if (e.data?.tipo === 'abrir') fn(leer(e.data.url)); };
  navigator.serviceWorker?.addEventListener('message', h);
  const inicial = leer(location.href);
  if (inicial) { fn(inicial); history.replaceState(null, '', location.pathname); }
  return () => navigator.serviceWorker?.removeEventListener('message', h);
}

// ---------- Botón "Instalar" en Android/Chrome ----------
type EventoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let eventoInstalar: EventoInstalar | null = null;
const oyentesInstalar = new Set<() => void>();
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); eventoInstalar = e as EventoInstalar; oyentesInstalar.forEach((f) => f()); });
addEventListener('appinstalled', () => { eventoInstalar = null; oyentesInstalar.forEach((f) => f()); });
export const puedeInstalarConBoton = () => !!eventoInstalar;
export const onCambioInstalar = (fn: () => void) => { oyentesInstalar.add(fn); return () => oyentesInstalar.delete(fn); };
export async function instalarConBoton() {
  if (!eventoInstalar) return false;
  await eventoInstalar.prompt();
  const r = await eventoInstalar.userChoice;
  eventoInstalar = null;
  oyentesInstalar.forEach((f) => f());
  return r.outcome === 'accepted';
}
