// Todo lo del hotel que necesita el servidor:
//   GET  ?llave=…            calendario iCal para Booking, Airbnb o Google
//   POST {accion:"avisos"}      correo y notificación de una reserva (con su llave secreta)
//   POST {accion:"sincronizar"} trae las reservas de otros canales (tarea o administrador)
//   POST {accion:"resumen"}     resumen del día (tarea o equipo)
//   POST {accion:"clave"}       clave pública de las notificaciones (equipo)
//   POST {accion:"tarea"}       avisa a quien le asignaron una tarea (administrador)
//
// Se publica sin "Verify JWT": cada acción comprueba por su cuenta quién llama.
//
// Secretos opcionales (sin ellos no salen correos):
//   GMAIL_USER, GMAIL_APP_PASSWORD

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { escribirICS, leerICS, urlPermitida } from "./ical.ts";
import { armarCorreos, transporte, type DatosCorreo } from "./correo.ts";
import { avisar, claves, destinatarios } from "./push.ts";
import { fecha, limpio, resumenDe } from "./textos.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CORREO = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });

/** Compara sin dar pistas por el tiempo que tarda. */
function iguales(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

type Contexto = { db: SupabaseClient; req: Request; url: string };

/** La tarea programada se identifica con una llave que solo conoce la base. */
async function esTarea({ db, req }: Contexto) {
  const llave = req.headers.get("x-llave") ?? "";
  if (!llave) return false;
  const { data } = await db.from("secretos").select("cron").eq("id", 1).single();
  return Boolean(data?.cron) && iguales(llave, data!.cron);
}

function comoQuienLlama({ req, url }: Contexto) {
  return createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    auth: { persistSession: false },
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
}

const tienePermiso = async (c: Contexto, funcion: "es_admin" | "es_personal") =>
  (await comoQuienLlama(c).rpc(funcion)).data === true;

// ---------------------------------------------------------------- Calendario
async function calendario(c: Contexto, llave: string) {
  const { data, error } = await c.db.rpc("eventos_calendario", { p_token: llave });
  if (error || !data) return new Response("No encontrado", { status: 404 });
  return new Response(escribirICS(data.titulo, data.eventos), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-store" },
  });
}

// ---------------------------------------------------------------- Canales
async function descargar(direccion: string): Promise<string> {
  let actual = direccion;
  for (let salto = 0; salto < 4; salto++) {
    // Cada redirección se vuelve a revisar.
    if (!urlPermitida(actual)) throw new Error("Esa dirección no es de un servicio de calendarios conocido.");
    const r = await fetch(actual, { redirect: "manual", signal: AbortSignal.timeout(15000), headers: { "User-Agent": "CasaBaquero/1.0" } });
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
      actual = new URL(r.headers.get("location")!, actual).href;
      continue;
    }
    if (!r.ok) throw new Error(`El servicio respondió con error ${r.status}.`);
    const lector = r.body!.getReader();
    const partes: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      total += value.length;
      if (total > 2_000_000) {
        await lector.cancel();
        throw new Error("El calendario es demasiado grande.");
      }
      partes.push(value);
    }
    return await new Blob(partes).text();
  }
  throw new Error("Demasiadas redirecciones.");
}

async function sincronizar(c: Contexto) {
  const { data: canales } = await c.db.from("canales").select("*").eq("activo", true).limit(60);
  const suma = { ok: true, canales: 0, nuevas: 0, canceladas: 0, cruces: 0, errores: 0 };
  const cruces: { habitacion: string; entrada: string; canal: string }[] = [];
  for (const canal of canales ?? []) {
    try {
      const eventos = leerICS(await descargar(canal.url));
      const { data, error } = await c.db.rpc("importar_eventos", { p_feed: canal.id, p_eventos: eventos });
      if (error) throw new Error(error.message);
      suma.canales++;
      suma.nuevas += data.nuevas;
      suma.canceladas += data.canceladas;
      suma.cruces += data.cruces;
      cruces.push(...data.nuevos_cruces);
    } catch (e) {
      suma.errores++;
      const mensaje = e instanceof Error ? e.message : "No se pudo leer.";
      console.error("canal", canal.id, mensaje);
      await c.db.from("canales").update({ ultimo_error: mensaje.slice(0, 200) }).eq("id", canal.id);
    }
  }
  if (cruces.length) {
    const { admins } = await destinatarios(c.db);
    const x = cruces[0];
    await avisar(c.db, admins, () => ({
      titulo: "¡Reserva cruzada!",
      texto: `Habitación ${x.habitacion}, ${fecha(x.entrada)} (${x.canal}). Revísala hoy.`,
      ruta: "/admin?ver=canales",
      etiqueta: "cruce",
    }));
  }
  return json(suma);
}

// ---------------------------------------------------------------- Reserva nueva
/** Marca antes de enviar, para no repetir. Si falla, quita la marca. */
async function unaSolaVez(db: SupabaseClient, id: string, columna: string, forzar: boolean, enviar: () => Promise<unknown>) {
  let marca = db.from("reservas").update({ [columna]: new Date().toISOString() }).eq("id", id);
  if (!forzar) marca = marca.is(columna, null);
  const { data, error } = await marca.select("id");
  if (error) return "error";
  if (!data?.length) return "ya_enviado";
  try {
    await enviar();
    return "enviado";
  } catch (e) {
    console.error("correo:", e instanceof Error ? e.message : e);
    await db.from("reservas").update({ [columna]: null }).eq("id", id);
    return "error";
  }
}

async function avisos(c: Contexto, token: string, pideReenviar: boolean) {
  if (!UUID.test(token)) return json({ resultado: "error" }, 400);
  const { data: r } = await c.db.from("reservas")
    .select("*, reserva_habitaciones(habitacion_id, habitaciones(nombre))").eq("token", token).maybeSingle();
  if (!r) return json({ resultado: "error" }, 404);
  const habitaciones: string[] = r.reserva_habitaciones.map((x: { habitaciones: { nombre: string } }) => x.habitaciones.nombre);

  // Solo un administrador puede pedir que se envíe otra vez.
  const reenviar = pideReenviar && (await tienePermiso(c, "es_admin"));

  // Notificación al celular del equipo, una vez por cada novedad.
  if (r.estado === "pendiente" || r.estado === "en_revision") {
    const hoy = new Date().toISOString().slice(0, 10);
    const { error: repetido } = await c.db.from("avisos_enviados")
      .insert({ fecha: hoy, canal: r.estado, destino: r.id });
    if (!repetido) {
      const { admins } = await destinatarios(c.db);
      await avisar(c.db, admins, () => ({
        titulo: r.estado === "en_revision" ? "Subieron un pago: revísalo" : "Nueva reserva",
        texto: `${limpio(r.nombre)} · ${habitaciones.join(", ")} · ${fecha(r.entrada)} → ${fecha(r.salida)}`,
        ruta: "/admin?ver=reservas",
        etiqueta: r.codigo,
      }));
    }
  }

  const tipo = r.estado === "confirmada" ? "confirmacion" : r.estado === "pendiente" ? "apartado" : null;
  if (!tipo || !CORREO.test(r.email)) return json({ resultado: "nada" });
  const correo = transporte();
  if (!correo) return json({ resultado: "sin_configurar" });

  const [{ data: ajustes }, { data: pago }] = await Promise.all([
    c.db.from("ajustes").select("*").eq("id", 1).single(),
    c.db.from("datos_pago").select("*").eq("id", 1).single(),
  ]);
  const sitio: string = ajustes?.url_sitio ?? "";
  const datos: DatosCorreo = {
    tipo,
    codigo: r.codigo,
    nombre: r.nombre,
    telefono: r.telefono,
    email: r.email,
    entrada: r.entrada,
    salida: r.salida,
    habitaciones,
    personas: r.adultos + r.ninos,
    extras: r.desglose?.extras ?? [],
    total: r.total,
    anticipo: r.anticipo,
    pagado: r.pagado,
    instrucciones: pago?.instrucciones ?? "",
    mensaje: r.mensaje,
    horaEntrada: ajustes?.hora_entrada ?? "",
    horaSalida: ajustes?.hora_salida ?? "",
    whatsapp: ajustes?.whatsapp ?? "",
    enlaceReserva: sitio ? `${sitio}/reserva/${r.token}` : "",
    enlaceQR: sitio ? `${sitio}/verificar/${r.qr}` : "",
    enlacePanel: sitio ? `${sitio}/admin?ver=reservas` : "",
  };
  const { huesped, hotel } = await armarCorreos(datos);

  const columna = tipo === "confirmacion" ? "correo_confirmacion_en" : "correo_apartado_en";
  const resultado = await unaSolaVez(c.db, r.id, columna, reenviar, () => correo.enviar({ to: r.email, ...huesped }));

  if (tipo === "apartado") {
    const destino = CORREO.test(pago?.correo_avisos ?? "") ? pago!.correo_avisos : Deno.env.get("GMAIL_USER")!;
    await unaSolaVez(c.db, r.id, "aviso_hotel_en", reenviar, () => correo.enviar({ to: destino, replyTo: r.email, ...hotel }));
  }
  return json({ resultado }, resultado === "error" ? 502 : 200);
}

// ---------------------------------------------------------------- Resumen del día
async function resumen(c: Contexto, tarea: boolean) {
  const { data: r, error } = await c.db.rpc("resumen_dia");
  if (error) throw new Error(error.message);
  const paraAdmin = resumenDe(r, true);
  const paraEquipo = resumenDe(r, false);
  const { admins, equipo } = await destinatarios(c.db);

  if (!tarea) {
    // "Enviar ahora": solo a quien lo pide.
    const { data } = await comoQuienLlama(c).auth.getUser(
      (c.req.headers.get("Authorization") ?? "").replace(/^Bearer /, "")
    );
    const yo = data.user?.id;
    if (!yo) return json({ ok: false }, 403);
    const mio = admins.includes(yo) ? paraAdmin : paraEquipo;
    const push = await avisar(c.db, [yo], () => ({ titulo: "Casa Baquero hoy", texto: mio.corto, ruta: "/app", etiqueta: "resumen" }));
    return json({ ok: true, push });
  }

  const push = await avisar(c.db, [...admins, ...equipo], (u) => ({
    titulo: "Casa Baquero hoy",
    texto: (admins.includes(u) ? paraAdmin : paraEquipo).corto,
    ruta: "/app",
    etiqueta: "resumen",
  }));

  let correoEstado = "sin_configurar";
  const correo = transporte();
  if (correo && paraAdmin.hayAlgo) {
    const { error: yaSalio } = await c.db.from("avisos_enviados").insert({ fecha: r.hoy, canal: "resumen", destino: "equipo" });
    if (!yaSalio) {
      const { data: pago } = await c.db.from("datos_pago").select("correo_avisos").eq("id", 1).single();
      const correoDe = async (id: string) => (await c.db.auth.admin.getUserById(id)).data.user?.email ?? "";
      const paraEllos = await Promise.all(admins.map(correoDe));
      if (CORREO.test(pago?.correo_avisos ?? "")) paraEllos.push(pago!.correo_avisos);
      const deEquipo = await Promise.all(equipo.map(correoDe));
      try {
        for (const to of new Set(paraEllos.filter((x) => CORREO.test(x)))) await correo.enviar({ to, subject: paraAdmin.asunto, text: paraAdmin.texto });
        if (paraEquipo.hayAlgo) {
          for (const to of new Set(deEquipo.filter((x) => CORREO.test(x)))) await correo.enviar({ to, subject: paraEquipo.asunto, text: paraEquipo.texto });
        }
        correoEstado = "enviado";
      } catch (e) {
        console.error("resumen por correo:", e instanceof Error ? e.message : e);
        correoEstado = "error";
      }
    }
  }
  return json({ ok: true, push, correo: correoEstado });
}

// ---------------------------------------------------------------- Tareas
/** El texto sale de la base: quien llama solo dice cuál tarea es. */
async function avisarTarea(c: Contexto, id: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return json({ ok: false }, 400);
  const { data: t } = await c.db.from("tareas").select("titulo, asignada_a, hecha_en").eq("id", id).maybeSingle();
  if (!t?.asignada_a || t.hecha_en) return json({ ok: true, push: 0 });
  const push = await avisar(c.db, [t.asignada_a], () => ({
    titulo: "Tienes una tarea nueva",
    texto: t.titulo,
    ruta: "/recepcion",
    etiqueta: `tarea-${id}`,
  }));
  return json({ ok: true, push });
}

// ---------------------------------------------------------------- Entrada
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!;
  const c: Contexto = {
    req,
    url,
    db: createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } }),
  };

  try {
    if (req.method === "GET") {
      const llave = new URL(req.url).searchParams.get("llave") ?? "";
      return /^[0-9a-f]{64}$/.test(llave) ? await calendario(c, llave) : new Response("No encontrado", { status: 404 });
    }
    if (req.method !== "POST") return json({ ok: false }, 405);

    const crudo = await req.text();
    if (crudo.length > 600) return json({ ok: false }, 413);
    let pedido: { accion?: unknown; token?: unknown; reenviar?: unknown; id?: unknown };
    try {
      pedido = JSON.parse(crudo || "{}");
    } catch {
      return json({ ok: false }, 400);
    }

    switch (pedido.accion) {
      case "avisos":
        return await avisos(c, String(pedido.token ?? ""), pedido.reenviar === true);
      case "sincronizar":
        if (!(await esTarea(c)) && !(await tienePermiso(c, "es_admin"))) return json({ ok: false }, 403);
        return await sincronizar(c);
      case "resumen": {
        const tarea = await esTarea(c);
        if (!tarea && !(await tienePermiso(c, "es_personal"))) return json({ ok: false }, 403);
        return await resumen(c, tarea);
      }
      case "clave":
        if (!(await tienePermiso(c, "es_personal"))) return json({ ok: false }, 403);
        return json({ ok: true, clave: (await claves(c.db)).vapid_publica });
      case "tarea":
        if (!(await tienePermiso(c, "es_admin"))) return json({ ok: false }, 403);
        return await avisarTarea(c, String(pedido.id ?? ""));
      default:
        return json({ ok: false }, 400);
    }
  } catch (e) {
    console.error("hotel:", e instanceof Error ? e.message : e);
    return json({ ok: false }, 500);
  }
});
