/* Todo lo que la página le pide al servidor. */
import { db, fallo, rpc } from './supabase';
import type {
  Ajustes, Bloque, CanalExterno, Conflicto, Cotizacion, DatosPago, Extra, ExtraElegido,
  Ficha, Foto, Habitacion, ItemRevision, Limpieza, ListaTareas, NuevaTarea, Ocupado, Persona, PuntoRevisado,
  Reserva, ReservaHuesped, Rol, Tablero, Temporada,
} from './tipos';

async function filas<T>(consulta: PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>) {
  const { data, error } = await consulta;
  if (error) throw fallo(error);
  return data as T;
}

// ---------- Público ----------------------------------------------------

export async function cargarCatalogo() {
  const [habitaciones, extras, temporadas, ajustes] = await Promise.all([
    filas<Habitacion[]>(db().from('habitaciones').select('*').order('orden')),
    filas<Extra[]>(db().from('extras').select('*').order('orden')),
    filas<Temporada[]>(db().from('temporadas').select('*').order('desde')),
    filas<Ajustes>(db().from('ajustes').select('*').eq('id', 1).single()),
  ]);
  return { habitaciones, extras, temporadas, ajustes };
}

export const cargarFotos = () => filas<Foto[]>(db().from('fotos').select('*').order('orden'));

export const disponibilidad = () => rpc<Ocupado[]>('disponibilidad');

export type Pedido = {
  habitaciones: string[];
  entrada: string;
  salida: string;
  extras: ExtraElegido[];
};

export const cotizar = (p: Pedido) => rpc<Cotizacion>('cotizar', { p });

export const crearReserva = (
  datos: Pedido & { adultos: number; ninos: number; nombre: string; telefono: string; email: string; mensaje: string }
) => rpc<{ codigo: string; token: string }>('crear_reserva', { datos });

export const reservaPorToken = (token: string) => rpc<ReservaHuesped | null>('reserva_por_token', { p_token: token });

export const consultarReserva = (codigo: string, telefono: string) =>
  rpc<ReservaHuesped | null>('consultar_reserva', { p_codigo: codigo, p_telefono: telefono });

/** Solo funciona mientras no haya pagado nada. */
export const cancelarApartado = (token: string) => rpc<ReservaHuesped>('cancelar_apartado', { p_token: token });

export type Verificacion = {
  codigo: string;
  estado: ReservaHuesped['estado'];
  entrada: string;
  salida: string;
  nombre: string;
  personas: number;
  habitaciones: string[];
  saldo_pendiente: boolean;
  hoy: string;
};

export const verificarQR = (qr: string) => rpc<Verificacion | null>('verificar_qr', { p_qr: qr });

/** Reduce la foto antes de subirla: carga rápido aun con datos móviles. */
export async function comprimirImagen(archivo: File, lado = 1600): Promise<Blob> {
  const imagen = await createImageBitmap(archivo);
  const escala = Math.min(1, lado / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  lienzo.getContext('2d')!.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  return new Promise((bien, mal) =>
    lienzo.toBlob((b) => (b ? bien(b) : mal(new Error('No se pudo leer la foto.'))), 'image/jpeg', 0.82)
  );
}

export async function subirComprobante(token: string, archivo: File) {
  const esPDF = archivo.type === 'application/pdf';
  const cuerpo = esPDF ? archivo : await comprimirImagen(archivo);
  if (cuerpo.size > 5 * 1024 * 1024) throw new Error('El archivo pesa más de 5 MB.');
  const ruta = `${token}/${crypto.randomUUID()}.${esPDF ? 'pdf' : 'jpg'}`;
  const { error } = await db().storage.from('comprobantes').upload(ruta, cuerpo, {
    contentType: esPDF ? 'application/pdf' : 'image/jpeg',
  });
  if (error) throw fallo(error);
  await rpc('adjuntar_comprobante', { p_token: token, p_ruta: ruta });
  void enviarAviso(token);
}

/** Pide al servidor los correos y avisos de una reserva. Si falla, la reserva sigue. */
export async function enviarAviso(token: string, reenviar = false): Promise<string> {
  try {
    const { data, error } = await db().functions.invoke('hotel', { body: { accion: 'avisos', token, reenviar } });
    return error ? 'error' : (data?.resultado ?? 'error');
  } catch {
    return 'error';
  }
}

// ---------- Sesión -------------------------------------------------------

export async function iniciarSesion(correo: string, clave: string) {
  const { error } = await db().auth.signInWithPassword({ email: correo, password: clave });
  if (error) throw new Error('Correo o contraseña incorrectos.');
}

export const cerrarSesion = () => db().auth.signOut();
export const soyAdmin = () => rpc<boolean>('es_admin');
export const soyDueno = () => rpc<boolean>('es_dueno');

// ---------- Recepción (equipo) ------------------------------------------

export const tablero = () => rpc<Tablero>('tablero');
export const ocupacion = (desde: string, hasta: string) => rpc<Bloque[]>('ocupacion', { p_desde: desde, p_hasta: hasta });
export const marcarLimpieza = (id: string, estado: Limpieza, nota = '') =>
  rpc<void>('marcar_limpieza', { p_habitacion: id, p_estado: estado, p_nota: nota });
export const buscarFicha = (por: { qr: string } | { codigo: string }) =>
  rpc<Ficha | null>('entrega_buscar', 'qr' in por ? { p_qr: por.qr } : { p_codigo: por.codigo });
export const registrarEntrega = (
  id: string,
  tipo: 'checkin' | 'checkout',
  datos: { personas: number; lista: PuntoRevisado[]; fotos: string[]; notas: string; saldo_recibido: number }
) => rpc<Ficha>('registrar_entrega', { p_reserva: id, p_tipo: tipo, p_datos: datos });

export const itemsRevision = (todos = false) => {
  let q = db().from('revision_items').select('*').order('orden');
  if (!todos) q = q.eq('activo', true);
  return filas<ItemRevision[]>(q);
};

export async function subirFotoEntrega(reservaId: string, tipo: string, archivo: File) {
  const ruta = `${reservaId}/${tipo}-${crypto.randomUUID()}.jpg`;
  const { error } = await db().storage.from('entregas').upload(ruta, await comprimirImagen(archivo), {
    contentType: 'image/jpeg',
  });
  if (error) throw fallo(error);
  return ruta;
}

export type NuevaManual = Pedido & {
  canal: string;
  nombre: string;
  telefono: string;
  email: string;
  adultos: number;
  ninos: number;
  pagado: number;
  total: string;
  notas: string;
};

export const registrarManual = (datos: NuevaManual) =>
  rpc<{ codigo: string; qr: string; total: number }>('registrar_manual', { datos });

// ---------- Administración ----------------------------------------------

export async function listarReservas() {
  await rpc('expirar_apartados');
  return filas<Reserva[]>(
    db().from('reservas').select('*, reserva_habitaciones(habitacion_id)')
      .order('entrada', { ascending: false }).limit(600)
  );
}

export const cambiarReserva = (id: string, cambios: Partial<Reserva> & { confirmado_en?: string }) =>
  filas<null>(db().from('reservas').update(cambios).eq('id', id));

export const crearBloqueo = (habitaciones: string[], desde: string, hasta: string, nota: string) =>
  rpc<void>('crear_bloqueo', { p_habitaciones: habitaciones, p_desde: desde, p_hasta: hasta, p_nota: nota });

export async function enlaceArchivo(bucket: 'comprobantes' | 'entregas', ruta: string) {
  const { data, error } = await db().storage.from(bucket).createSignedUrl(ruta, 600);
  if (error) throw fallo(error);
  return data.signedUrl;
}

export const guardarHabitacion = (id: string, cambios: Partial<Habitacion>) =>
  filas<null>(db().from('habitaciones').update(cambios).eq('id', id));

export const guardarExtra = (extra: Extra) => filas<null>(db().from('extras').upsert(extra));
export const guardarTemporada = (t: Partial<Temporada>) => filas<null>(db().from('temporadas').upsert(t));
export const borrarTemporada = (id: string) => filas<null>(db().from('temporadas').delete().eq('id', id));

export const guardarAjustes = (a: Ajustes) => filas<null>(db().from('ajustes').update(a).eq('id', 1));
export const leerDatosPago = () =>
  filas<DatosPago>(db().from('datos_pago').select('instrucciones, correo_avisos, telefono_avisos').eq('id', 1).single());
export const guardarDatosPago = (d: DatosPago) => filas<null>(db().from('datos_pago').update(d).eq('id', 1));

export const guardarItem = (item: Partial<ItemRevision>) => filas<null>(db().from('revision_items').upsert(item));
export const borrarItem = (id: string) => filas<null>(db().from('revision_items').delete().eq('id', id));

// ---------- Canales --------------------------------------------------------

export const listarCanales = () => filas<CanalExterno[]>(db().from('canales').select('*').order('creado_en'));
export const agregarCanal = (c: Pick<CanalExterno, 'habitacion_id' | 'canal' | 'url'>) =>
  filas<null>(db().from('canales').insert(c));
export const quitarCanal = (id: string) => filas<null>(db().from('canales').delete().eq('id', id));
export const listarCalendarios = () => filas<{ id: string; token: string }[]>(db().from('calendarios').select('*'));
export const listarConflictos = () =>
  filas<Conflicto[]>(db().from('conflictos').select('*').eq('resuelto', false).order('entrada'));
export const resolverConflicto = (id: string) =>
  filas<null>(db().from('conflictos').update({ resuelto: true }).eq('id', id));

export async function sincronizarCanales() {
  const { data, error } = await db().functions.invoke('hotel', { body: { accion: 'sincronizar' } });
  if (error || !data?.ok) throw new Error('No se pudo sincronizar. Intenta de nuevo en un momento.');
  return data as { canales: number; nuevas: number; canceladas: number; cruces: number; errores: number };
}

/** Dirección que se pega en Booking, Airbnb o Google Calendar. */
export const urlCalendario = (token: string) =>
  `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/hotel?llave=${token}`;

// ---------- Tareas ----------------------------------------------------------

export const listarTareas = () => rpc<ListaTareas>('tareas_lista');
export const guardarTarea = (p: NuevaTarea) => rpc<string>('guardar_tarea', { p });
export const asignarTarea = (id: string, usuario: string | null) => rpc<void>('asignar_tarea', { p_id: id, p_user: usuario });
export const marcarTarea = (id: string, hecha: boolean) => rpc<void>('marcar_tarea', { p_id: id, p_hecha: hecha });
export const borrarTarea = (id: string) => rpc<void>('borrar_tarea', { p_id: id });
/** Notificación al celular de quien quedó encargado. Si falla, la tarea igual queda. */
export const avisarTarea = (id: string) => db().functions.invoke('hotel', { body: { accion: 'tarea', id } }).catch(() => null);

// ---------- Equipo ----------------------------------------------------------

export const equipo = () => rpc<Persona[]>('equipo');
export const editarPersona = (p: Persona) =>
  rpc<void>('editar_persona', { p_user: p.user_id, p_nombre: p.nombre, p_telefono: p.telefono, p_avisos: p.avisos });

async function pedirAlEquipo(body: Record<string, string>) {
  const { error } = await db().functions.invoke('equipo', { body });
  if (!error) return;
  let mensaje = '';
  try {
    mensaje = (await (error.context as Response).json()).error ?? '';
  } catch {
    console.error(error);
  }
  throw new Error(mensaje || 'No se pudo completar. Revisa tu conexión e intenta de nuevo.');
}

export const crearPersona = (d: { nombre: string; correo: string; clave: string; telefono: string; rol: Exclude<Rol, 'dueno'> }) =>
  pedirAlEquipo({ accion: 'crear', ...d });
export const cambiarClave = (id: string, clave: string) => pedirAlEquipo({ accion: 'clave', user_id: id, clave });
export const eliminarPersona = (id: string) => pedirAlEquipo({ accion: 'eliminar', user_id: id });
