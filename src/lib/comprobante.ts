/* El comprobante de la reserva en PDF, armado en el aparato del huésped.
   Las librerías solo se descargan cuando alguien lo pide. */
import type { PDFFont } from 'pdf-lib';
import type { useTexto } from '../i18n/reserva';
import { fechaLarga, pesos } from './fechas';
import type { Ajustes, ReservaHuesped } from './tipos';

type Opciones = {
  tx: ReturnType<typeof useTexto>['tx'];
  lang: string;
  ajustes: Ajustes;
  /** Dirección de la página, para el código QR. */
  sitio: string;
};

const DIRECCION = 'Antigua vía a Restrepo, 150 m adelante de Pozo Azul, vereda Vanguardia · Villavicencio';

// Las letras básicas de un PDF no traen emojis ni todos los alfabetos.
const seguro = (s: string) => s.replace(/\s/g, ' ').replace(/→/g, '-').replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');

/** Parte un texto en renglones que quepan en el ancho dado. */
function renglones(texto: string, fuente: PDFFont, tamano: number, ancho: number): string[] {
  const salida: string[] = [];
  for (const parrafo of texto.split('\n')) {
    let linea = '';
    for (const palabra of seguro(parrafo).split(' ')) {
      const prueba = linea ? `${linea} ${palabra}` : palabra;
      if (linea && fuente.widthOfTextAtSize(prueba, tamano) > ancho) {
        salida.push(linea);
        linea = palabra;
      } else linea = prueba;
    }
    salida.push(linea);
  }
  return salida;
}

export async function crearComprobante(r: ReservaHuesped, { tx, lang, ajustes, sitio }: Opciones): Promise<Blob> {
  const [{ PDFDocument, StandardFonts, rgb }, { default: QR }] = await Promise.all([import('pdf-lib'), import('qrcode')]);
  const verde = rgb(0.06, 0.24, 0.18);
  const dorado = rgb(0.77, 0.66, 0.42);
  const gris = rgb(0.42, 0.42, 0.42);
  const raya = rgb(0.89, 0.87, 0.82);

  const doc = await PDFDocument.create();
  doc.setTitle(`Casa Baquero ${r.codigo}`);
  let pagina = doc.addPage([595, 842]);
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const negrita = await doc.embedFont(StandardFonts.HelveticaBold);
  const titulo = await doc.embedFont(StandardFonts.TimesRoman);
  const escribir = (texto: string, x: number, y: number, size: number, font = normal, color = rgb(0.1, 0.1, 0.1)) =>
    pagina.drawText(seguro(texto), { x, y, size, font, color });
  const centrado = (texto: string, y: number, size: number, font = normal, color = gris) =>
    escribir(texto, (595 - font.widthOfTextAtSize(seguro(texto), size)) / 2, y, size, font, color);

  // Encabezado
  pagina.drawRectangle({ x: 0, y: 712, width: 595, height: 130, color: verde });
  escribir('FINCA HOTEL CASA BAQUERO', 48, 802, 10, negrita, dorado);
  escribir(tx(`est_${r.estado}`), 48, 766, 26, titulo, rgb(1, 1, 1));
  escribir(`${tx('codigo')}: ${r.codigo}`, 48, 737, 13, negrita, rgb(1, 1, 1));
  escribir(r.nombre, 48, 674, 20, titulo, verde);

  // Datos
  const filas: [string, string][] = [
    [tx('llegada'), `${fechaLarga(r.entrada, lang)} · ${ajustes.hora_entrada}`],
    [tx('salida'), `${fechaLarga(r.salida, lang)} · ${ajustes.hora_salida}`],
    [tx('pasoCuartos'), r.habitaciones.join(', ')],
    [tx('personasTitulo'), String(r.adultos + r.ninos)],
    ...(r.desglose.extras?.length
      ? [[tx('pasoExtras'), r.desglose.extras.map((x) => `${x.cantidad} × ${x.nombre}`).join(', ')] as [string, string]]
      : []),
    [tx('total'), pesos(r.total)],
    ...(r.pagado > 0 ? [[tx('pagado'), pesos(r.pagado)] as [string, string]] : []),
    ...(r.estado === 'confirmada' && r.total > r.pagado ? [[tx('saldo'), pesos(r.total - r.pagado)] as [string, string]] : []),
  ];
  let y = 640;
  for (const [nombre, valor] of filas) {
    escribir(nombre, 48, y, 11, normal, gris);
    for (const [i, linea] of renglones(valor, negrita, 11, 340).entries()) {
      if (i) y -= 15;
      escribir(linea, 547 - negrita.widthOfTextAtSize(linea, 11), y, 11, negrita);
    }
    pagina.drawLine({ start: { x: 48, y: y - 9 }, end: { x: 547, y: y - 9 }, thickness: 0.7, color: raya });
    y -= 27;
  }

  // Cómo pagar, mientras falte el anticipo
  if (r.estado === 'pendiente') {
    const lineas = renglones(r.instrucciones_pago || tx('sinInstrucciones'), normal, 11, 465).slice(0, 12);
    const alto = 44 + lineas.length * 15;
    pagina.drawRectangle({ x: 48, y: y - alto + 6, width: 499, height: alto, color: rgb(0.97, 0.95, 0.9) });
    escribir(tx('paga', { v: pesos(r.anticipo) }), 64, y - 16, 13, negrita, verde);
    lineas.forEach((linea, i) => escribir(linea, 64, y - 36 - i * 15, 11));
    y -= alto + 8;
  }

  // QR para mostrar al llegar
  if (r.estado !== 'cancelada' && r.estado !== 'vencida') {
    if (y < 270) {
      pagina = doc.addPage([595, 842]);
      y = 790;
    }
    const imagen = await QR.toDataURL(`${sitio}/verificar/${r.qr}`, { width: 420, margin: 1, color: { dark: '#0f3d2e', light: '#ffffff' } });
    const bytes = Uint8Array.from(atob(imagen.split(',')[1]), (c) => c.charCodeAt(0));
    pagina.drawImage(await doc.embedPng(bytes), { x: (595 - 140) / 2, y: y - 150, width: 140, height: 140 });
    centrado(tx('muestraQR'), y - 166, 10);
  }

  // Pie
  pagina.drawLine({ start: { x: 48, y: 74 }, end: { x: 547, y: 74 }, thickness: 0.7, color: raya });
  centrado(DIRECCION, 56, 9);
  centrado(`WhatsApp +${ajustes.whatsapp} · ${sitio.replace(/^https?:\/\//, '')}`, 40, 9);

  return new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' });
}

export function descargar(archivo: Blob, nombre: string) {
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
