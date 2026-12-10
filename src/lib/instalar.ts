/* La app instalable del equipo. Solo se activa en las páginas del hotel por
   dentro, para que a los huéspedes no se les ofrezca instalarla. */
import { useSyncExternalStore } from 'react';

type AvisoDeInstalar = Event & { prompt(): Promise<void> };

let aviso: AvisoDeInstalar | null = null;
const oyentes = new Set<() => void>();
const cambio = () => oyentes.forEach((f) => f());

// Android y los computadores lo mandan una sola vez y temprano: hay que guardarlo.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  aviso = e as AvisoDeInstalar;
  cambio();
});
window.addEventListener('appinstalled', () => {
  aviso = null;
  cambio();
});

function suscribir(f: () => void) {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
}

/** `true` cuando el navegador permite instalar con un solo toque. */
export const usePuedeInstalar = () => useSyncExternalStore(suscribir, () => aviso !== null);

export async function instalar() {
  const guardado = aviso;
  if (!guardado) return;
  aviso = null;
  cambio();
  // Si el navegador no puede mostrarlo ahora, queda el botón con los pasos.
  await guardado.prompt().catch(() => {});
}

export const esApp = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Pone lo que el celular necesita para instalarla. Devuelve cómo quitarlo. */
export function activarModoApp(): () => void {
  const puestos: Element[] = [];
  const poner = (etiqueta: 'link' | 'meta', atributos: Record<string, string>) => {
    const el = document.createElement(etiqueta);
    Object.entries(atributos).forEach(([k, v]) => el.setAttribute(k, v));
    document.head.appendChild(el);
    puestos.push(el);
  };
  poner('link', { rel: 'manifest', href: '/manifest.webmanifest' });
  poner('link', { rel: 'apple-touch-icon', href: '/icono-180.png' });
  poner('meta', { name: 'mobile-web-app-capable', content: 'yes' });
  poner('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' });
  poner('meta', { name: 'apple-mobile-web-app-title', content: 'Casa Baquero' });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  return () => puestos.forEach((el) => el.remove());
}
