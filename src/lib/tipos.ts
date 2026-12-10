export type Habitacion = {
  id: string;
  nombre: string;
  zona: string;
  capacidad: number;
  camas: string;
  resumen: string;
  descripcion: string;
  comodidades: string[];
  fotos: string[];
  precio_baja: number;
  precio_media: number;
  precio_alta: number;
  componentes: string[];
  orden: number;
  activa: boolean;
};

export type Extra = {
  id: string;
  categoria: 'comida' | 'decoracion' | 'servicio';
  nombre: string;
  descripcion: string;
  precio: number;
  unidad: 'unidad' | 'persona' | 'noche';
  maximo: number;
  cupo: number;
  habitaciones: string[];
  activo: boolean;
  orden: number;
};

export type Temporada = { id: string; nombre: string; nivel: 'media' | 'alta'; desde: string; hasta: string };

export type Ajustes = {
  whatsapp: string;
  url_sitio: string;
  iva_porcentaje: number;
  anticipo_porcentaje: number;
  horas_apartado: number;
  max_noches: number;
  hora_entrada: string;
  hora_salida: string;
};

export type Ocupado = { habitacion_id: string; entrada: string; salida: string };

export type ExtraElegido = { id: string; cantidad: number };

export type Cotizacion = {
  noches: number;
  noches_baja: number;
  noches_media: number;
  noches_alta: number;
  habitaciones: { id: string; nombre: string; subtotal: number }[];
  extras: { id: string; nombre: string; cantidad: number; precio: number; unidad: Extra['unidad']; valor: number }[];
  hospedaje: number;
  iva: number;
  iva_porcentaje: number;
  extras_total: number;
  total: number;
  anticipo: number;
  capacidad: number;
};

export type Estado = 'pendiente' | 'en_revision' | 'confirmada' | 'completada' | 'cancelada' | 'vencida';

export type Canal =
  | 'web' | 'whatsapp' | 'telefono' | 'presencial'
  | 'booking' | 'airbnb' | 'expedia' | 'google' | 'otro';

export const NOMBRE_ESTADO: Record<Estado, string> = {
  pendiente: 'Esperando pago',
  en_revision: 'Pago por revisar',
  confirmada: 'Confirmada',
  completada: 'Terminada',
  cancelada: 'Cancelada',
  vencida: 'Vencida',
};

export const NOMBRE_CANAL: Record<Canal, string> = {
  web: 'Página web',
  whatsapp: 'WhatsApp',
  telefono: 'Teléfono',
  presencial: 'En el hotel',
  booking: 'Booking',
  airbnb: 'Airbnb',
  expedia: 'Expedia',
  google: 'Google Calendar',
  otro: 'Otro',
};

/** Lo que ve el huésped de su propia reserva. */
export type ReservaHuesped = {
  codigo: string;
  token: string;
  qr: string;
  estado: Estado;
  entrada: string;
  salida: string;
  nombre: string;
  adultos: number;
  ninos: number;
  total: number;
  anticipo: number;
  pagado: number;
  desglose: Cotizacion;
  vence_en: string | null;
  tiene_comprobante: boolean;
  habitaciones: string[];
  instrucciones_pago: string;
};

/** La reserva completa, solo para administradores. */
export type Reserva = {
  id: string;
  codigo: string;
  token: string;
  qr: string;
  estado: Estado;
  canal: Canal;
  es_bloqueo: boolean;
  entrada: string;
  salida: string;
  nombre: string;
  telefono: string;
  email: string;
  adultos: number;
  ninos: number;
  total: number;
  anticipo: number;
  pagado: number;
  desglose: Partial<Cotizacion>;
  mensaje: string;
  notas: string;
  comprobante: string | null;
  vence_en: string | null;
  creado_en: string;
  reserva_habitaciones: { habitacion_id: string }[];
};

export type Turno = {
  qr: string;
  codigo: string;
  nombre: string;
  telefono: string;
  estado: Estado;
  canal: Canal;
  entrada: string;
  salida: string;
  personas: number;
  habitaciones: string[];
  saldo: number;
  llegada_en: string | null;
};

export type Limpieza = 'lista' | 'sucia' | 'en_aseo' | 'mantenimiento';

export const NOMBRE_LIMPIEZA: Record<Limpieza, string> = {
  lista: 'Lista',
  sucia: 'Por asear',
  en_aseo: 'En aseo',
  mantenimiento: 'En arreglo',
};

export type Cuarto = {
  id: string;
  nombre: string;
  zona: string;
  limpieza: Limpieza;
  nota: string;
  huesped: string | null;
  bloqueado: boolean;
};

export type Tablero = {
  hoy: string;
  llegan: Turno[];
  salen: Turno[];
  en_casa: Turno[];
  manana: Turno[];
  proximas: Turno[];
  por_revisar: Turno[];
  sin_pagar: Turno[];
  cuartos: Cuarto[];
};

/** Una barra del calendario por habitaciones. */
export type Bloque = {
  habitacion_id: string;
  id: string;
  qr: string;
  codigo: string;
  nombre: string;
  estado: Estado;
  canal: Canal;
  es_bloqueo: boolean;
  entrada: string;
  salida: string;
  llegada_en: string | null;
  salida_en: string | null;
  personas: number;
};

export type PuntoRevisado = { area: string; nombre: string; ok: boolean; nota: string };

export type Entrega = {
  tipo: 'checkin' | 'checkout';
  hecho_en: string;
  hecho_por_correo: string;
  personas: number;
  lista: PuntoRevisado[];
  fotos: string[];
  notas: string;
  saldo_recibido: number;
};

export type Ficha = {
  id: string;
  qr: string;
  codigo: string;
  estado: Estado;
  canal: Canal;
  nombre: string;
  telefono: string;
  entrada: string;
  salida: string;
  adultos: number;
  ninos: number;
  mensaje: string;
  notas: string;
  extras: Cotizacion['extras'];
  total: number;
  pagado: number;
  llegada_en: string | null;
  salida_en: string | null;
  habitaciones: string[];
  hoy: string;
  checkin: Entrega | null;
  checkout: Entrega | null;
};

export type Rol = 'dueno' | 'administrador' | 'trabajador';

export type Persona = {
  user_id: string;
  correo: string;
  nombre: string;
  telefono: string;
  avisos: boolean;
  rol: Rol;
};

export type CanalExterno = {
  id: string;
  habitacion_id: string;
  canal: 'booking' | 'airbnb' | 'expedia' | 'google' | 'otro';
  url: string;
  activo: boolean;
  ultima_sync: string | null;
  ultimo_error: string;
  eventos: number;
};

export type Conflicto = {
  id: string;
  habitacion_id: string;
  entrada: string;
  salida: string;
  detalle: string;
  creado_en: string;
};

export type DatosPago = { instrucciones: string; correo_avisos: string; telefono_avisos: string };

export type ItemRevision = { id: string; area: string; nombre: string; orden: number; activo: boolean };

export type Foto = { id: string; url: string; titulo: string; album: string; orden: number; visible: boolean };

export type Tarea = {
  id: string;
  titulo: string;
  nota: string;
  habitacion_id: string | null;
  habitacion: string | null;
  es_aseo: boolean;
  fecha: string;
  diaria: boolean;
  asignada_a: string | null;
  asignada_nombre: string;
  mia: boolean;
  hecha: boolean;
  hecha_por: string;
};

export type ListaTareas = { hoy: string; tareas: Tarea[] };

export type NuevaTarea = {
  titulo: string;
  nota: string;
  habitacion_id: string;
  asignada_a: string;
  fecha: string;
  diaria: boolean;
  es_aseo: boolean;
};
