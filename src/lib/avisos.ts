/* Notificaciones del navegador (Web Push). */
import { db, fallo, rpc } from './supabase';

export type EstadoAvisos = 'no-disponible' | 'bloqueados' | 'apagados' | 'activos';

const soportado = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const registro = () => navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready);

export async function estadoAvisos(): Promise<EstadoAvisos> {
  if (!soportado()) return 'no-disponible';
  if (Notification.permission === 'denied') return 'bloqueados';
  const actual = await (await registro()).pushManager.getSubscription();
  return actual && Notification.permission === 'granted' ? 'activos' : 'apagados';
}

async function llamar(body: Record<string, unknown>) {
  const { data, error } = await db().functions.invoke('hotel', { body });
  if (error) throw fallo(error);
  return data as { ok: boolean; clave?: string; push?: number; correo?: string };
}

function aBytes(base64: string) {
  const s = atob((base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

export async function activarAvisos() {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('No diste permiso para los avisos.');
  // La primera vez, el servidor genera sus claves.
  let clave = await rpc<string>('clave_avisos');
  if (!clave) clave = (await llamar({ accion: 'clave' })).clave ?? '';
  if (!clave) throw new Error('El servidor de avisos todavía no está listo.');
  const sw = await registro();
  const sub =
    (await sw.pushManager.getSubscription()) ??
    (await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: aBytes(clave) }));
  const j = sub.toJSON();
  await rpc('guardar_suscripcion', { p_endpoint: sub.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth });
}

export async function desactivarAvisos() {
  const sub = await (await registro()).pushManager.getSubscription();
  if (!sub) return;
  await rpc('borrar_suscripcion', { p_endpoint: sub.endpoint });
  await sub.unsubscribe();
}

export async function probarAviso() {
  const r = await llamar({ accion: 'resumen' });
  return r.push ? 'Enviado. Debe llegarte en unos segundos.' : 'Se envió el resumen.';
}
