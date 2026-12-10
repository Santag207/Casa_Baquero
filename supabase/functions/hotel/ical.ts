// Leer y escribir calendarios en formato iCal (el que usan Booking, Airbnb y Google).
// Sin dependencias, para poder probarlo por separado.

export type Evento = { uid: string; entrada: string; salida: string; resumen: string };

// Solo se descargan calendarios de estos servicios: así nadie puede usar el
// servidor para consultar direcciones internas.
const PERMITIDOS = [
  "booking.com",
  "airbnb.com",
  "airbnb.com.co",
  "airbnb.es",
  "expedia.com",
  "expediapartnercentral.com",
  "vrbo.com",
  "homeaway.com",
  "tripadvisor.com",
  "calendar.google.com",
  "despegar.com",
  "hostelworld.com",
];

export function urlPermitida(direccion: string): boolean {
  let u: URL;
  try {
    u = new URL(direccion);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return false;
  const h = u.hostname.toLowerCase();
  return PERMITIDOS.some((d) => h === d || h.endsWith(`.${d}`));
}

/** "20261215" o "20261215T150000Z" → "2026-12-15" (en hora de Colombia). */
function aFecha(valor: string): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(valor.trim());
  if (!m) return null;
  const [, a, mes, d, h, min, s, z] = m;
  if (!h || !z) return `${a}-${mes}-${d}`;
  const utc = Date.UTC(+a, +mes - 1, +d, +h, +min, +s);
  return new Date(utc - 5 * 3600_000).toISOString().slice(0, 10);
}

const siguiente = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

const quitarEscapes = (s: string) => s.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1");

export function leerICS(texto: string): Evento[] {
  if (!texto.includes("BEGIN:VCALENDAR")) throw new Error("El enlace no devolvió un calendario.");
  // Las líneas largas continúan en la siguiente, con un espacio al comienzo.
  const lineas = texto.replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const eventos: Evento[] = [];
  let actual: Record<string, string> | null = null;
  for (const linea of lineas) {
    if (linea === "BEGIN:VEVENT") actual = {};
    else if (linea === "END:VEVENT" && actual) {
      const entrada = aFecha(actual.DTSTART ?? "");
      let salida = aFecha(actual.DTEND ?? "");
      if (entrada && actual.STATUS !== "CANCELLED") {
        if (!salida || salida <= entrada) salida = siguiente(entrada);
        eventos.push({
          uid: (actual.UID || `${entrada}-${salida}`).slice(0, 200),
          entrada,
          salida,
          resumen: quitarEscapes(actual.SUMMARY ?? "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, 80),
        });
      }
      actual = null;
    } else if (actual) {
      const dos = linea.indexOf(":");
      if (dos > 0) actual[linea.slice(0, dos).split(";")[0].toUpperCase()] = linea.slice(dos + 1);
    }
    if (eventos.length >= 1000) break;
  }
  return eventos;
}

const escapar = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Las líneas de más de 75 bytes se parten, como pide el formato. */
function doblar(linea: string): string {
  const partes: string[] = [];
  let resto = linea;
  while (resto.length > 70) {
    partes.push(resto.slice(0, 70));
    resto = resto.slice(70);
  }
  partes.push(resto);
  return partes.join("\r\n ");
}

export function escribirICS(
  titulo: string,
  eventos: { uid: string; entrada: string; salida: string; titulo: string; detalle: string }[],
  ahora = new Date()
): string {
  const sello = ahora.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lineas = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Casa Baquero//Reservas//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapar(titulo)}`,
  ];
  for (const e of eventos) {
    lineas.push(
      "BEGIN:VEVENT",
      `UID:${escapar(e.uid)}@casabaquero`,
      `DTSTAMP:${sello}`,
      `DTSTART;VALUE=DATE:${e.entrada.replace(/-/g, "")}`,
      `DTEND;VALUE=DATE:${e.salida.replace(/-/g, "")}`,
      `SUMMARY:${escapar(e.titulo)}`,
      ...(e.detalle ? [`DESCRIPTION:${escapar(e.detalle)}`] : []),
      "END:VEVENT"
    );
  }
  lineas.push("END:VCALENDAR");
  return lineas.map(doblar).join("\r\n") + "\r\n";
}
