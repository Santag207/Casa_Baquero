import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** `null` mientras no existan las variables en `.env.local`. */
export const supabase = url && key ? createClient(url, key) : null;

export function db() {
  if (!supabase) throw new Error('La base de datos aún no está conectada.');
  return supabase;
}

/** Los mensajes que escribimos en la base se muestran tal cual; lo demás, no. */
export function fallo(error: { message: string; code?: string }): Error {
  if (error.code === 'P0001') return new Error(error.message);
  console.error(error);
  return new Error('No se pudo completar. Revisa tu conexión e intenta de nuevo.');
}

export async function rpc<T>(nombre: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await db().rpc(nombre, args);
  if (error) throw fallo(error);
  return data as T;
}
