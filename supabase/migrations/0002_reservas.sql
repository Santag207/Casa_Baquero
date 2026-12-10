-- =====================================================================
-- 0002 · Precios, disponibilidad y reservas desde la página
--
-- El precio SIEMPRE lo calcula el servidor. Lo que mande el navegador
-- como valor se ignora.
-- =====================================================================

create function public.hoy_hotel()
returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Bogota')::date;
$$;

-- ---------- Frenos contra abusos --------------------------------------
create function public.quien_llama()
returns text language sql stable set search_path = '' as $$
  select md5(coalesce(
    nullif(trim(split_part(nullif(current_setting('request.headers', true), '')::json ->> 'x-forwarded-for', ',', 1)), ''),
    'local'));
$$;

create function public.frenar(p_accion text, p_max integer, p_ventana interval, p_mensaje text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.intentos where creado_en < now() - interval '2 days';
  if (select count(*) from public.intentos
       where quien = public.quien_llama() and accion = p_accion
         and creado_en > now() - p_ventana) >= p_max then
    raise exception '%', p_mensaje;
  end if;
  insert into public.intentos (quien, accion) values (public.quien_llama(), p_accion);
end;
$$;

-- ---------- Temporadas y precios --------------------------------------
create function public.nivel_de(p_fecha date)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.temporadas where nivel = 'alta' and p_fecha between desde and hasta) then 'alta'
    when exists (select 1 from public.temporadas where nivel = 'media' and p_fecha between desde and hasta) then 'media'
    else 'baja'
  end;
$$;

-- Los cuartos reales que ocupa una selección (la cabaña completa son dos).
create function public.cuartos_de(p_ids text[])
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(u order by u), '{}') from (
    select unnest(case when cardinality(h.componentes) > 0 then h.componentes else array[h.id] end) as u
      from public.habitaciones h
     where h.id = any (p_ids)
  ) x;
$$;

create function public.calcular(p_ids text[], p_entrada date, p_salida date, p_extras jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  a            public.ajustes;
  h            public.habitaciones;
  e            public.extras;
  v_item       jsonb;
  v_noches     integer := p_salida - p_entrada;
  v_cuartos    text[];
  v_lineas     jsonb := '[]'::jsonb;
  v_extras     jsonb := '[]'::jsonb;
  v_vistos     text[] := '{}';
  v_baja       integer;
  v_media      integer;
  v_alta       integer;
  v_sub        integer;
  v_hospedaje  integer := 0;
  v_extras_tot integer := 0;
  v_capacidad  integer := 0;
  v_cant       integer;
  v_valor      integer;
  v_iva        integer;
  v_total      integer;
begin
  select * into a from public.ajustes where id = 1;

  if p_ids is null or cardinality(p_ids) not between 1 and 12 then
    raise exception 'Elige al menos una habitación.';
  end if;
  if v_noches is null or v_noches < 1 then
    raise exception 'La salida debe ser después de la llegada.';
  end if;
  if v_noches > a.max_noches then
    raise exception 'Máximo % noches por reserva. Para estadías más largas escríbenos.', a.max_noches;
  end if;
  if (select count(*) from public.habitaciones where id = any (p_ids) and activa) <> cardinality(p_ids) then
    raise exception 'Una de las habitaciones no está disponible.';
  end if;
  v_cuartos := public.cuartos_de(p_ids);
  if (select count(distinct u) from unnest(v_cuartos) u) <> cardinality(v_cuartos) then
    raise exception 'Elegiste la cabaña completa y también una de sus habitaciones.';
  end if;

  select count(*) filter (where n = 'baja'), count(*) filter (where n = 'media'), count(*) filter (where n = 'alta')
    into v_baja, v_media, v_alta
    from (select public.nivel_de(d::date) as n
            from generate_series(p_entrada, p_salida - 1, interval '1 day') d) t;

  for h in select * from public.habitaciones where id = any (p_ids) order by orden loop
    v_sub := v_baja * h.precio_baja + v_media * h.precio_media + v_alta * h.precio_alta;
    v_hospedaje := v_hospedaje + v_sub;
    v_capacidad := v_capacidad + h.capacidad;
    v_lineas := v_lineas || jsonb_build_object(
      'id', h.id, 'nombre', h.nombre, 'subtotal', v_sub,
      'precio_baja', h.precio_baja, 'precio_media', h.precio_media, 'precio_alta', h.precio_alta);
  end loop;

  if p_extras is not null and jsonb_typeof(p_extras) = 'array' then
    if jsonb_array_length(p_extras) > 30 then
      raise exception 'Demasiados extras.';
    end if;
    for v_item in select * from jsonb_array_elements(p_extras) loop
      select * into e from public.extras where id = v_item ->> 'id' and activo;
      if e.id is null then
        raise exception 'Uno de los extras ya no está disponible.';
      end if;
      if e.id = any (v_vistos) then
        raise exception 'Un extra está repetido.';
      end if;
      v_vistos := v_vistos || e.id;
      if coalesce(v_item ->> 'cantidad', '') !~ '^[0-9]{1,2}$' then
        raise exception 'Revisa las cantidades de los extras.';
      end if;
      v_cant := (v_item ->> 'cantidad')::integer;
      if v_cant < 1 or v_cant > e.maximo then
        raise exception 'De "%" puedes pedir máximo %.', e.nombre, e.maximo;
      end if;
      if cardinality(e.habitaciones) > 0 and not (e.habitaciones && p_ids) then
        raise exception '"%" solo está disponible en la habitación %.', e.nombre, array_to_string(e.habitaciones, ', ');
      end if;
      v_valor := e.precio * v_cant * (case when e.unidad = 'noche' then v_noches else 1 end);
      v_extras_tot := v_extras_tot + v_valor;
      v_capacidad := v_capacidad + e.cupo * v_cant;
      v_extras := v_extras || jsonb_build_object(
        'id', e.id, 'nombre', e.nombre, 'cantidad', v_cant, 'precio', e.precio,
        'unidad', e.unidad, 'valor', v_valor);
    end loop;
  end if;

  v_iva := round(v_hospedaje * a.iva_porcentaje / 100.0);
  v_total := v_hospedaje + v_iva + v_extras_tot;

  return jsonb_build_object(
    'noches', v_noches,
    'noches_baja', v_baja, 'noches_media', v_media, 'noches_alta', v_alta,
    'habitaciones', v_lineas,
    'extras', v_extras,
    'hospedaje', v_hospedaje,
    'iva', v_iva, 'iva_porcentaje', a.iva_porcentaje,
    'extras_total', v_extras_tot,
    'total', v_total,
    'anticipo', least(v_total, (round(v_total * a.anticipo_porcentaje / 100.0 / 1000) * 1000)::integer),
    'capacidad', v_capacidad
  );
end;
$$;

-- Lo que usa la página para mostrar el valor antes de reservar.
create function public.cotizar(p jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_ids     text[];
  v_entrada date;
  v_salida  date;
begin
  if p is null or char_length(p::text) > 4000 or jsonb_typeof(p -> 'habitaciones') <> 'array' then
    raise exception 'Datos no válidos.';
  end if;
  begin
    v_entrada := (p ->> 'entrada')::date;
    v_salida := (p ->> 'salida')::date;
  exception when others then
    raise exception 'Revisa las fechas.';
  end;
  select coalesce(array_agg(x), '{}') into v_ids from jsonb_array_elements_text(p -> 'habitaciones') x;
  return public.calcular(v_ids, v_entrada, v_salida, p -> 'extras');
end;
$$;

-- ---------- Disponibilidad --------------------------------------------
create function public.expirar_apartados()
returns void language sql security definer set search_path = '' as $$
  update public.reservas set estado = 'vencida'
   where estado = 'pendiente' and vence_en is not null and vence_en < now();
$$;

-- Solo fechas ocupadas por cuarto: ningún dato de las personas.
create function public.disponibilidad()
returns table (habitacion_id text, entrada date, salida date)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.expirar_apartados();
  return query
    select r.habitacion_id, lower(r.periodo), upper(r.periodo)
      from public.reserva_habitaciones r
     where r.ocupa
       and r.periodo && daterange(public.hoy_hotel(), public.hoy_hotel() + 540)
     order by 1, 2;
end;
$$;

create function public.codigo_nuevo()
returns text language plpgsql security definer set search_path = '' as $$
declare
  letras constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v      text;
  azar   text;
begin
  loop
    azar := replace(gen_random_uuid()::text, '-', '');
    v := 'CB-';
    for i in 0..5 loop
      v := v || substr(letras, 1 + (('x' || substr(azar, 1 + i * 2, 2))::bit(8)::integer % 32), 1);
    end loop;
    exit when not exists (select 1 from public.reservas where codigo = v);
  end loop;
  return v;
end;
$$;

create function public.ocupar(p_reserva uuid, p_cuartos text[], p_entrada date, p_salida date)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.reserva_habitaciones (reserva_id, habitacion_id, periodo)
  select p_reserva, u, daterange(p_entrada, p_salida) from unnest(p_cuartos) u;
exception when exclusion_violation then
  raise exception 'Esas fechas acaban de ocuparse. Elige otras fechas u otra habitación.';
end;
$$;

-- ---------- Reservar desde la página ----------------------------------
create function public.crear_reserva(datos jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  a          public.ajustes;
  r          public.reservas;
  v_ids      text[];
  v_entrada  date;
  v_salida   date;
  v_adultos  integer;
  v_ninos    integer;
  v_nombre   text;
  v_telefono text;
  v_email    text;
  v_calculo  jsonb;
begin
  if datos is null or char_length(datos::text) > 5000 or jsonb_typeof(datos -> 'habitaciones') <> 'array' then
    raise exception 'Datos no válidos.';
  end if;
  begin
    v_entrada := (datos ->> 'entrada')::date;
    v_salida  := (datos ->> 'salida')::date;
    v_adultos := (datos ->> 'adultos')::integer;
    v_ninos   := coalesce((datos ->> 'ninos')::integer, 0);
  exception when others then
    raise exception 'Revisa las fechas y el número de personas.';
  end;
  select coalesce(array_agg(x), '{}') into v_ids from jsonb_array_elements_text(datos -> 'habitaciones') x;

  v_nombre   := regexp_replace(trim(coalesce(datos ->> 'nombre', '')), '\s+', ' ', 'g');
  v_telefono := regexp_replace(coalesce(datos ->> 'telefono', ''), '[^0-9+]', '', 'g');
  v_email    := lower(trim(coalesce(datos ->> 'email', '')));

  if char_length(v_nombre) not between 3 and 80 or v_nombre ~ '[<>{}\\]|https?:' then
    raise exception 'Escribe tu nombre completo.';
  end if;
  if v_telefono !~ '^\+?[0-9]{7,15}$' then
    raise exception 'Revisa el número de WhatsApp.';
  end if;
  if char_length(v_email) > 120 or v_email !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' then
    raise exception 'Revisa el correo.';
  end if;
  if v_adultos is null or v_adultos not between 1 and 60 or v_ninos not between 0 and 60 then
    raise exception 'Revisa el número de personas.';
  end if;
  if v_entrada is null or v_salida is null or v_entrada < public.hoy_hotel() then
    raise exception 'La llegada no puede ser en el pasado.';
  end if;
  if v_entrada > public.hoy_hotel() + 540 then
    raise exception 'Solo recibimos reservas hasta con año y medio de anticipación.';
  end if;

  perform public.frenar('reservar', 8, interval '1 hour',
    'Has hecho muchas reservas seguidas. Escríbenos por WhatsApp.');
  perform public.expirar_apartados();
  if (select count(*) from public.reservas
       where estado = 'pendiente' and telefono = v_telefono) >= 3 then
    raise exception 'Ya tienes varias reservas sin pagar. Paga o cancela una antes de apartar otra.';
  end if;

  v_calculo := public.calcular(v_ids, v_entrada, v_salida, datos -> 'extras');
  if v_adultos + v_ninos > (v_calculo ->> 'capacidad')::integer then
    raise exception 'Son % personas y lo elegido tiene cupo para %. Agrega otra habitación.',
      v_adultos + v_ninos, v_calculo ->> 'capacidad';
  end if;

  select * into a from public.ajustes where id = 1;
  insert into public.reservas (
    codigo, estado, canal, entrada, salida, nombre, telefono, email, adultos, ninos,
    total, anticipo, desglose, mensaje, vence_en
  ) values (
    public.codigo_nuevo(), 'pendiente', 'web', v_entrada, v_salida, v_nombre, v_telefono, v_email,
    v_adultos, v_ninos, (v_calculo ->> 'total')::integer, (v_calculo ->> 'anticipo')::integer,
    v_calculo, left(trim(coalesce(datos ->> 'mensaje', '')), 500),
    now() + make_interval(hours => a.horas_apartado)
  ) returning * into r;

  perform public.ocupar(r.id, public.cuartos_de(v_ids), v_entrada, v_salida);

  return jsonb_build_object('codigo', r.codigo, 'token', r.token, 'qr', r.qr,
    'total', r.total, 'anticipo', r.anticipo, 'vence_en', r.vence_en);
end;
$$;

-- ---------- El huésped consulta su reserva ----------------------------
create function public.nombres_habitaciones(p_reserva uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(h.nombre order by h.orden), '[]'::jsonb)
    from public.reserva_habitaciones x join public.habitaciones h on h.id = x.habitacion_id
   where x.reserva_id = p_reserva;
$$;

create function public.ficha_huesped(r public.reservas)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'codigo', r.codigo, 'token', r.token, 'qr', r.qr, 'estado', r.estado,
    'entrada', r.entrada, 'salida', r.salida, 'nombre', r.nombre,
    'adultos', r.adultos, 'ninos', r.ninos,
    'total', r.total, 'anticipo', r.anticipo, 'pagado', r.pagado,
    'desglose', r.desglose, 'vence_en', r.vence_en,
    'tiene_comprobante', r.comprobante is not null,
    'habitaciones', public.nombres_habitaciones(r.id),
    'instrucciones_pago', case when r.estado in ('pendiente', 'en_revision', 'confirmada') and r.pagado < r.total
                          then (select instrucciones from public.datos_pago where id = 1) else '' end
  );
$$;

create function public.consultar_reserva(p_codigo text, p_telefono text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.reservas;
  v_digitos text := regexp_replace(coalesce(p_telefono, ''), '[^0-9]', '', 'g');
begin
  if (select count(*) from public.intentos where quien = public.quien_llama()
        and accion = 'consulta_fallida' and creado_en > now() - interval '15 minutes') >= 5 then
    raise exception 'Demasiados intentos. Espera 15 minutos.';
  end if;
  perform public.expirar_apartados();
  select * into r from public.reservas
   where codigo = upper(trim(left(coalesce(p_codigo, ''), 20))) and not es_bloqueo
     and char_length(v_digitos) >= 7
     and right(regexp_replace(telefono, '[^0-9]', '', 'g'), 7) = right(v_digitos, 7);
  if r.id is null then
    insert into public.intentos (quien, accion) values (public.quien_llama(), 'consulta_fallida');
    return null;
  end if;
  return public.ficha_huesped(r);
end;
$$;

-- Con el enlace secreto que recibió al reservar.
create function public.reserva_por_token(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.reservas;
begin
  perform public.expirar_apartados();
  select * into r from public.reservas where token = p_token;
  if r.id is null then
    return null;
  end if;
  return public.ficha_huesped(r);
end;
$$;

-- Lo que se ve al escanear el QR: lo justo para verificar.
create function public.verificar_qr(p_qr uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.reservas;
begin
  perform public.expirar_apartados();
  select * into r from public.reservas where qr = p_qr and not es_bloqueo;
  if r.id is null then
    return null;
  end if;
  return jsonb_build_object(
    'codigo', r.codigo, 'estado', r.estado, 'entrada', r.entrada, 'salida', r.salida,
    'nombre', split_part(r.nombre, ' ', 1) ||
      case when split_part(r.nombre, ' ', 2) <> '' then ' ' || left(split_part(r.nombre, ' ', 2), 1) || '.' else '' end,
    'personas', r.adultos + r.ninos,
    'habitaciones', public.nombres_habitaciones(r.id),
    'saldo_pendiente', r.total > r.pagado,
    'hoy', public.hoy_hotel()
  );
end;
$$;

-- ---------- Comprobante de pago ---------------------------------------
create function public.puede_subir_comprobante(p_carpeta text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.reservas
                  where token::text = p_carpeta and estado in ('pendiente', 'en_revision'))
     and (select count(*) from storage.objects
           where bucket_id = 'comprobantes' and name like p_carpeta || '/%') < 5;
$$;

create function public.adjuntar_comprobante(p_token uuid, p_ruta text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.reservas;
begin
  select * into r from public.reservas where token = p_token for update;
  if r.id is null or r.estado not in ('pendiente', 'en_revision') then
    raise exception 'Esta reserva ya no admite comprobantes. Escríbenos por WhatsApp.';
  end if;
  if p_ruta is null or p_ruta !~ ('^' || p_token::text || '/[0-9a-f-]{36}\.(jpg|png|pdf)$')
     or not exists (select 1 from storage.objects where bucket_id = 'comprobantes' and name = p_ruta) then
    raise exception 'El archivo no se subió bien. Intenta de nuevo.';
  end if;
  update public.reservas set comprobante = p_ruta, estado = 'en_revision', vence_en = null where id = r.id;
end;
$$;

-- ---------- Permisos ---------------------------------------------------
revoke execute on all functions in schema public from public;

grant execute on function public.cotizar(jsonb)                      to anon, authenticated;
grant execute on function public.disponibilidad()                    to anon, authenticated;
grant execute on function public.crear_reserva(jsonb)                to anon, authenticated;
grant execute on function public.consultar_reserva(text, text)       to anon, authenticated;
grant execute on function public.reserva_por_token(uuid)             to anon, authenticated;
grant execute on function public.verificar_qr(uuid)                  to anon, authenticated;
grant execute on function public.adjuntar_comprobante(uuid, text)    to anon, authenticated;
grant execute on function public.puede_subir_comprobante(text)       to anon, authenticated;
grant execute on function public.es_admin()                          to anon, authenticated;
grant execute on function public.es_personal()                       to anon, authenticated;
grant execute on function public.es_dueno()                          to authenticated;
grant execute on function public.nivel_de(date)                      to anon, authenticated;
grant execute on function public.expirar_apartados()                 to authenticated, service_role;
