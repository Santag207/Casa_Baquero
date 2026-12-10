-- Defensas contra bots.
--
-- 1. Quien llama se identifica por la dirección que pone Cloudflare
--    (cf-connecting-ip). Antes se usaba el primer valor de x-forwarded-for,
--    que el visitante puede inventar para saltarse los frenos.
-- 2. Topes generales a las reservas de la página, que no dependen de la
--    dirección: así un bot con muchas direcciones tampoco puede dejar el
--    hotel "lleno" de apartados falsos.

create or replace function public.quien_llama()
returns text language sql stable set search_path = '' as $$
  select md5(coalesce(
    nullif(trim(h ->> 'cf-connecting-ip'), ''),
    nullif(trim(split_part(h ->> 'x-forwarded-for', ',', 1)), ''),
    'local'))
  from (select nullif(current_setting('request.headers', true), '')::json as h) x;
$$;

create function public.frenar_bots()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  muchas constant text := 'Estamos recibiendo muchas reservas. Escríbenos por WhatsApp y te apartamos las fechas.';
begin
  -- Solo lo que entra por la página: el equipo registra sin límites.
  if new.canal <> 'web' or new.es_bloqueo then
    return new;
  end if;
  -- Una a la vez, para que mil peticiones juntas no pasen todas el conteo.
  perform pg_advisory_xact_lock(hashtext('reservas-de-la-pagina'));

  if (select count(*) from public.reservas
       where canal = 'web' and creado_en > now() - interval '1 hour') >= 30 then
    raise exception '%', muchas;
  end if;
  if (select count(*) from public.reservas where canal = 'web' and estado = 'pendiente') >= 40 then
    raise exception '%', muchas;
  end if;
  if new.email <> ''
     and (select count(*) from public.reservas where estado = 'pendiente' and email = new.email) >= 3 then
    raise exception 'Ya tienes varias reservas sin pagar. Paga o cancela una antes de apartar otra.';
  end if;
  -- El nombre sale en los correos: sin direcciones web, para que nadie los use de propaganda.
  if new.nombre ~* '(www\.|[a-z0-9-]\.(com|net|org|info|xyz|ru|ly|me|io|co)(/|\s|$))' then
    raise exception 'Escribe solo tu nombre, sin direcciones web.';
  end if;
  return new;
end;
$$;

create trigger reservas_frenar_bots before insert on public.reservas
  for each row execute function public.frenar_bots();

revoke execute on function public.frenar_bots() from public, anon, authenticated;
