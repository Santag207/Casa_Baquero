// Notificaciones a los celulares del equipo (Web Push).
// Las claves se generan solas la primera vez y quedan en una tabla que solo
// el servidor puede leer.

import webpush from "npm:web-push@3.6.7";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

export async function claves(db: SupabaseClient) {
  const leer = async () =>
    (await db.from("secretos").select("vapid_publica, vapid_privada").eq("id", 1).single()).data;
  let s = await leer();
  if (!s?.vapid_publica) {
    const nuevas = webpush.generateVAPIDKeys();
    // Solo se escriben si siguen vacías, para no cambiarlas dos veces.
    await db.from("secretos")
      .update({ vapid_publica: nuevas.publicKey, vapid_privada: nuevas.privateKey })
      .eq("id", 1).eq("vapid_publica", "");
    s = await leer();
  }
  return s!;
}

export type Aviso = { titulo: string; texto: string; ruta: string; etiqueta?: string };

/** Envía a los celulares de esas personas. Devuelve cuántos llegaron. */
export async function avisar(db: SupabaseClient, usuarios: string[], aviso: (usuario: string) => Aviso): Promise<number> {
  if (!usuarios.length) return 0;
  const { data: subs } = await db.from("push_suscripciones").select("endpoint, user_id, p256dh, auth").in("user_id", usuarios);
  if (!subs?.length) return 0;
  const k = await claves(db);
  const correo = Deno.env.get("GMAIL_USER") || "reservascasabaquero@gmail.com";
  let enviados = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(aviso(s.user_id)),
          { vapidDetails: { subject: `mailto:${correo}`, publicKey: k.vapid_publica, privateKey: k.vapid_privada }, TTL: 86400 }
        );
        enviados++;
      } catch (e) {
        const estado = (e as { statusCode?: number }).statusCode;
        // El celular ya no recibe: se borra para no insistir.
        if (estado === 404 || estado === 410) await db.from("push_suscripciones").delete().eq("endpoint", s.endpoint);
        else console.error("push:", estado ?? (e instanceof Error ? e.message : e));
      }
    })
  );
  return enviados;
}

/** Quién recibe avisos: dueño y administradores, y trabajadores aparte. */
export async function destinatarios(db: SupabaseClient) {
  const [a, p] = await Promise.all([
    db.from("admins").select("user_id, es_dueno, avisos"),
    db.from("personal").select("user_id, avisos"),
  ]);
  const admins = (a.data ?? []).filter((x) => x.es_dueno || x.avisos).map((x) => x.user_id as string);
  const equipo = (p.data ?? []).filter((x) => x.avisos).map((x) => x.user_id as string);
  return { admins, equipo };
}
