/* Las fechas viajan como "AAAA-MM-DD". Se calculan en UTC para que ningún
   cambio de hora mueva un día. */

export const hoyISO = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());

const aTiempo = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

export const sumarDias = (iso: string, n: number) =>
  new Date(aTiempo(iso) + n * 86_400_000).toISOString().slice(0, 10);

export const noches = (entrada: string, salida: string) =>
  Math.round((aTiempo(salida) - aTiempo(entrada)) / 86_400_000);

/** Cada noche de una estadía (sin el día de salida). */
export const nochesDe = (entrada: string, salida: string) =>
  Array.from({ length: Math.max(0, noches(entrada, salida)) }, (_, i) => sumarDias(entrada, i));

function formato(iso: string, opciones: Intl.DateTimeFormatOptions, idioma: string) {
  if (!iso) return '';
  return new Intl.DateTimeFormat(idioma === 'es' ? 'es-CO' : idioma, { ...opciones, timeZone: 'UTC' })
    .format(new Date(aTiempo(iso)));
}

export const fechaCorta = (iso: string, idioma = 'es') =>
  formato(iso, { weekday: 'short', day: 'numeric', month: 'short' }, idioma);

export const fechaLarga = (iso: string, idioma = 'es') =>
  formato(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, idioma);

export const nombreMes = (iso: string, idioma = 'es') =>
  formato(iso, { month: 'long', year: 'numeric' }, idioma);

export const pesos = (n: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n);

export const enlaceWhatsApp = (telefono: string, mensaje: string) =>
  `https://wa.me/${telefono.replace(/\D/g, '')}?text=${encodeURIComponent(mensaje)}`;

/** Deja solo números. A un celular colombiano sin indicativo le pone el 57. */
export function normalizarTelefono(texto: string): string {
  const digitos = texto.replace(/\D/g, '');
  return digitos.length === 10 && digitos.startsWith('3') ? `57${digitos}` : digitos;
}

/** Enlace para guardar la estadía en el calendario del huésped. */
export function enlaceGoogleCalendar(titulo: string, entrada: string, salida: string, detalle: string) {
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: titulo,
    dates: `${entrada.replace(/-/g, '')}/${salida.replace(/-/g, '')}`,
    details: detalle,
    location: 'Finca Hotel Casa Baquero, Villavicencio',
  });
  return `https://calendar.google.com/calendar/render?${p}`;
}
