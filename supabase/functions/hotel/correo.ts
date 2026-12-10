// Correo al huésped (con comprobante en PDF y QR) y aviso al hotel.

import { Buffer } from "node:buffer";
import nodemailer from "npm:nodemailer@10.6.6";
import QRCode from "npm:qrcode@1.5.4";
import { PDFDocument, rgb, StandardFonts } from "npm:pdf-lib@1.17.1";
import { escaparHTML as e, fecha, limpio, pesos } from "./textos.ts";

export type DatosCorreo = {
  tipo: "apartado" | "confirmacion";
  codigo: string;
  nombre: string;
  telefono: string;
  email: string;
  entrada: string;
  salida: string;
  habitaciones: string[];
  personas: number;
  extras: { nombre: string; cantidad: number; valor: number }[];
  total: number;
  anticipo: number;
  pagado: number;
  instrucciones: string;
  mensaje: string;
  horaEntrada: string;
  horaSalida: string;
  whatsapp: string;
  /** Vacío si todavía no se ha escrito la dirección del sitio. */
  enlaceReserva: string;
  enlaceQR: string;
  enlacePanel: string;
};

const VERDE = "#0f3d2e";
const DORADO = "#a68b5c";

function filas(d: DatosCorreo): [string, string][] {
  return [
    ["Código", d.codigo],
    ["Llegada", `${fecha(d.entrada)} ${d.entrada.slice(0, 4)}, desde ${d.horaEntrada}`],
    ["Salida", `${fecha(d.salida)} ${d.salida.slice(0, 4)}, hasta ${d.horaSalida}`],
    ["Habitación", d.habitaciones.join(", ")],
    ["Personas", String(d.personas)],
    ...d.extras.map((x): [string, string] => [`${x.cantidad} × ${x.nombre}`, pesos(x.valor)]),
    ["Total", pesos(d.total)],
    d.tipo === "confirmacion" ? ["Pagado", pesos(d.pagado)] : ["Para confirmar", pesos(d.anticipo)],
  ];
}

function plantilla(titulo: string, intro: string, d: DatosCorreo, extra: string, boton?: [string, string]) {
  const tabla = filas(d)
    .map(([k, v]) => `<tr><td style="padding:7px 0;color:#667;border-bottom:1px solid #eee">${e(k)}</td><td style="padding:7px 0;text-align:right;font-weight:600;border-bottom:1px solid #eee">${e(v)}</td></tr>`)
    .join("");
  return `<!doctype html><html lang="es"><body style="margin:0;background:#f6f3ec;font-family:Arial,Helvetica,sans-serif;color:#222">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" style="max-width:540px;background:#fff;border-radius:14px;overflow:hidden" cellpadding="0" cellspacing="0">
<tr><td style="background:${VERDE};color:#fff;padding:26px 28px">
<div style="font-size:11px;letter-spacing:3px;color:${DORADO}">FINCA HOTEL CASA BAQUERO</div>
<div style="font-family:Georgia,serif;font-size:26px;margin-top:6px">${e(titulo)}</div></td></tr>
<tr><td style="padding:24px 28px">
<p style="margin:0 0 16px;line-height:1.5">${e(intro)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">${tabla}</table>
${extra}
${boton ? `<p style="text-align:center;margin:24px 0 8px"><a href="${e(boton[1])}" style="background:${VERDE};color:#fff;text-decoration:none;padding:13px 24px;border-radius:8px;font-weight:700;display:inline-block">${e(boton[0])}</a></p>` : ""}
</td></tr>
<tr><td style="padding:16px 28px;background:#faf8f3;font-size:12px;color:#667">Antigua vía a Restrepo, 150 m adelante de Pozo Azul, vereda Vanguardia · Villavicencio<br>WhatsApp +${e(d.whatsapp)}</td></tr>
</table></td></tr></table></body></html>`;
}

async function pdf(d: DatosCorreo, qrPNG: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const pagina = doc.addPage([595, 842]);
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const negrita = await doc.embedFont(StandardFonts.HelveticaBold);
  const verde = rgb(0.06, 0.24, 0.18);
  // Las fuentes básicas del PDF no tienen todos los caracteres.
  const seguro = (s: string) => s.replace(/[^\x20-\x7E -ÿ]/g, "?");
  pagina.drawRectangle({ x: 0, y: 742, width: 595, height: 100, color: verde });
  pagina.drawText("FINCA HOTEL CASA BAQUERO", { x: 48, y: 800, size: 11, font: negrita, color: rgb(0.8, 0.72, 0.55) });
  pagina.drawText(d.tipo === "confirmacion" ? "Reserva confirmada" : "Comprobante de reserva", { x: 48, y: 768, size: 22, font: negrita, color: rgb(1, 1, 1) });
  let y = 705;
  pagina.drawText(seguro(limpio(d.nombre)), { x: 48, y, size: 15, font: negrita, color: verde });
  y -= 30;
  for (const [k, v] of filas(d)) {
    pagina.drawText(seguro(k).slice(0, 44), { x: 48, y, size: 11, font: normal, color: rgb(0.4, 0.4, 0.4) });
    const valor = seguro(v).slice(0, 60);
    pagina.drawText(valor, { x: 547 - negrita.widthOfTextAtSize(valor, 11), y, size: 11, font: negrita });
    pagina.drawLine({ start: { x: 48, y: y - 8 }, end: { x: 547, y: y - 8 }, thickness: 0.5, color: rgb(0.9, 0.9, 0.9) });
    y -= 26;
  }
  const imagen = await doc.embedPng(qrPNG);
  pagina.drawImage(imagen, { x: 222, y: Math.max(y - 170, 60), width: 150, height: 150 });
  pagina.drawText("Muestra este codigo al llegar.", { x: 224, y: Math.max(y - 186, 44), size: 10, font: normal });
  return await doc.save();
}

export function transporte() {
  const usuario = Deno.env.get("GMAIL_USER");
  const clave = Deno.env.get("GMAIL_APP_PASSWORD")?.replace(/\s/g, "");
  if (!usuario || !clave) return null;
  const smtp = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: usuario, pass: clave } });
  const de = { name: "Finca Hotel Casa Baquero", address: usuario };
  return {
    enviar: (m: { to: string | string[]; subject: string; text: string; html?: string; replyTo?: string; attachments?: unknown[] }) =>
      smtp.sendMail({ from: de, ...m }),
  };
}

export async function armarCorreos(d: DatosCorreo) {
  const qr = await QRCode.toDataURL(d.enlaceQR || d.codigo, { width: 420, margin: 2, color: { dark: VERDE, light: "#ffffff" } });
  const png = Buffer.from(qr.split(",")[1], "base64");
  const adjunto = { filename: `Reserva-${d.codigo}.pdf`, content: Buffer.from(await pdf(d, png)), contentType: "application/pdf" };
  const nombre = limpio(d.nombre).split(" ")[0];

  const confirmada = d.tipo === "confirmacion";
  const titulo = confirmada ? "¡Reserva confirmada!" : "Apartamos tus fechas";
  const intro = confirmada
    ? `Hola ${nombre}, recibimos tu pago. Te esperamos. Muestra el código QR al llegar.`
    : `Hola ${nombre}, tus fechas quedaron apartadas. Para confirmarlas envía el anticipo de ${pesos(d.anticipo)} y sube el comprobante.`;
  const pago = !confirmada && d.instrucciones
    ? `<div style="margin-top:18px;padding:14px;background:#faf6ea;border-radius:8px;white-space:pre-line;font-size:14px">${e(d.instrucciones)}</div>`
    : "";
  const qrHTML = `<p style="text-align:center;margin:20px 0 0"><img src="cid:qr" width="170" height="170" alt="Código QR ${e(d.codigo)}"></p>`;

  const huesped = {
    subject: `${titulo} · ${d.codigo} · Casa Baquero`,
    text: `${intro}\n\n${filas(d).map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${!confirmada ? d.instrucciones : ""}\n${d.enlaceReserva}`,
    html: plantilla(titulo, intro, d, pago + qrHTML, d.enlaceReserva ? ["Ver mi reserva", d.enlaceReserva] : undefined),
    attachments: [{ filename: `QR-${d.codigo}.png`, content: png, cid: "qr" }, adjunto],
  };
  const resumen = `${limpio(d.nombre)} · ${d.telefono} · ${d.email}${d.mensaje ? ` · "${limpio(d.mensaje)}"` : ""}`;
  const hotel = {
    subject: `Nueva reserva ${d.codigo}: ${limpio(d.nombre)}, ${fecha(d.entrada)}`,
    text: `${resumen}\n\n${filas(d).map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${d.enlacePanel}`,
    html: plantilla("Entró una reserva", resumen, d, "", d.enlacePanel ? ["Abrir el panel", d.enlacePanel] : undefined),
    attachments: [adjunto],
  };
  return { huesped, hotel };
}
