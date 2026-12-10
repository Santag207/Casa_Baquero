-- =====================================================================
-- 0005 · Tareas automáticas
--   · Cada 15 minutos: traer reservas de Booking, Airbnb y Google.
--   · Cada mañana a las 7 (Colombia): resumen del día al equipo.
-- Si se instala en otro proyecto, cambiar la dirección.
-- =====================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create function public.llamar_hotel(p_accion text)
returns void language sql security definer set search_path = '' as $$
  select net.http_post(
    url     := 'https://pbumhncqkdnwptgqqjcf.supabase.co/functions/v1/hotel',
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-llave', (select cron from public.secretos where id = 1)),
    body    := jsonb_build_object('accion', p_accion),
    timeout_milliseconds := 60000
  );
$$;
revoke execute on function public.llamar_hotel(text) from public, anon, authenticated;

select cron.schedule('sincronizar-canales', '*/15 * * * *',
  $$ select public.llamar_hotel('sincronizar') where exists (select 1 from public.canales where activo) $$);
select cron.schedule('resumen-diario', '0 12 * * *', $$ select public.llamar_hotel('resumen') $$);
