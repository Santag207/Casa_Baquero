// Textos de correos y notificaciones. Sin dependencias, para probarlos aparte.

export type Turno = { nombre: string; habitaciones: string[]; personas: number; saldo: number; entrada: string; salida: string };
export type ResumenDia = {
  hoy: string;
  llegan: Turno[];
  salen: Turno[];
  en_casa: Turno[];
  manana: Turno[];
  por_revisar: Turno[];
  cruces: number;
  por_asear: string[];
};

export const pesos = (n: number) => `$${Math.round(n).toLocaleString("es-CO")}`;

export const fecha = (iso: string) =>
  new Intl.DateTimeFormat("es-CO", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
    .format(new Date(`${iso}T00:00:00Z`));

/** Lo que escribe el público va en un solo renglón y recortado. */
export const limpio = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 80);

export const escaparHTML = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const cuartos = (t: Turno) => t.habitaciones.join(", ").replace(/Habitación /g, "");

/** El resumen de la mañana. `paraAdmin` incluye dinero y pagos por revisar. */
export function resumenDe(r: ResumenDia, paraAdmin: boolean) {
  const fila = (t: Turno) =>
    `• ${limpio(t.nombre)}, hab. ${cuartos(t)}` + (paraAdmin && t.saldo > 0 ? `, debe ${pesos(t.saldo)}` : "");
  const secciones: [string, string[]][] = [
    ["Llegan hoy", r.llegan.map(fila)],
    ["Salen hoy", r.salen.map(fila)],
    ["Llegan mañana", r.manana.map(fila)],
    ["Por asear", r.por_asear.length ? [`• ${r.por_asear.join(", ")}`] : []],
  ];
  if (paraAdmin) {
    secciones.push(["Pagos por revisar", r.por_revisar.map(fila)]);
    if (r.cruces) secciones.push(["¡Reservas cruzadas!", [`• ${r.cruces} por resolver en el panel`]]);
  }
  const llenas = secciones.filter(([, f]) => f.length);
  const corto = [
    `${r.llegan.length} llegan`,
    `${r.salen.length} salen`,
    r.por_asear.length ? `${r.por_asear.length} por asear` : "",
    paraAdmin && r.por_revisar.length ? `${r.por_revisar.length} pagos por revisar` : "",
    paraAdmin && r.cruces ? `¡${r.cruces} cruces!` : "",
  ].filter(Boolean).join(" · ");
  return {
    hayAlgo: llenas.length > 0,
    asunto: `Casa Baquero: resumen del ${fecha(r.hoy)}`,
    corto,
    texto: llenas.length
      ? llenas.map(([t, f]) => `${t}:\n${f.join("\n")}`).join("\n\n")
      : "Hoy no hay llegadas ni salidas.",
  };
}
