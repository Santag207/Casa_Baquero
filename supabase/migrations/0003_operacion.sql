-- =====================================================================
-- 0003 · Operación del hotel: recepción, aseo, entradas y salidas,
--        equipo, canales externos y avisos
-- =====================================================================

-- ---------- Reservas que registra el hotel ----------------------------
-- Las que llegan por WhatsApp, por teléfono, en la puerta o por otra app.
create function public.registrar_manual(datos jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r         public.reservas;
  v_ids     text[];
  v_entrada date;
  v_salida  date;
  v_adultos integer;
  v_ninos   integer;
  v_pagado  integer;
  v_total   integer;
  v_canal   text := coalesce(datos ->> 'canal', 'presencial');
  v_calculo jsonb;
begin
  if not public.es_personal() then
    raise exception 'No tienes permiso para hacer esto.';
  end if;
  if datos is null or char_length(datos::text) > 6000 or jsonb_typeof(datos -> 'habitaciones') <> 'array' then
    raise exception 'Datos no válidos.';
  end if;
  if v_canal not in ('whatsapp', 'telefono', 'presencial', 'booking', 'airbnb', 'expedia', 'otro') then
    raise exception 'Datos no válidos.';
  end if;
  begin
    v_entrada := (datos ->> 'entrada')::date;
    v_salida  := (datos ->> 'salida')::date;
    v_adultos := coalesce((datos ->> 'adultos')::integer, 1);
    v_ninos   := coalesce((datos ->> 'ninos')::integer, 0);
    v_pagado  := coalesce((datos ->> 'pagado')::integer, 0);
    v_total   := nullif(datos ->> 'total', '')::integer;
  exception when others then
    raise exception 'Revisa las fechas y los números.';
  end;
  if char_length(trim(coalesce(datos ->> 'nombre', ''))) < 2 then
    raise exception 'Escribe el nombre del huésped.';
  end if;
  if v_entrada is null or v_salida is null or v_entrada < public.hoy_hotel() - 1 then
    raise exception 'Revisa las fechas.';
  end if;
  select coalesce(array_agg(x), '{}') into v_ids from jsonb_array_elements_text(datos -> 'habitaciones') x;

  v_calculo := public.calcular(v_ids, v_entrada, v_salida, datos -> 'extras');
  -- Solo un administrador puede cobrar un valor distinto al de la tarifa.
  if v_total is null or not public.es_admin() then
    v_total := (v_calculo ->> 'total')::integer;
  end if;
  if v_total < 0 or v_pagado < 0 or v_pagado > v_total then
    raise exception 'El valor pagado no puede ser mayor que el total.';
  end if;

  insert into public.reservas (
    codigo, estado, canal, entrada, salida, nombre, telefono, email, adultos, ninos,
    total, anticipo, pagado, desglose, notas, confirmado_en
  ) values (
    public.codigo_nuevo(), 'confirmada', v_canal, v_entrada, v_salida,
    left(trim(datos ->> 'nombre'), 80),
    left(regexp_replace(coalesce(datos ->> 'telefono', ''), '[^0-9+]', '', 'g'), 20),
    left(lower(trim(coalesce(datos ->> 'email', ''))), 120),
    greatest(v_adultos, 0), greatest(v_ninos, 0), v_total, 0, v_pagado,
    v_calculo, left(coalesce(datos ->> 'notas', ''), 1000), now()
  ) returning * into r;

  perform public.ocupar(r.id, public.cuartos_de(v_ids), v_entrada, v_salida);
  return jsonb_build_object('id', r.id, 'codigo', r.codigo, 'qr', r.qr, 'total', r.total);
end;
$$;

-- Cerrar un cuarto (arreglos, uso de la familia).
create function public.crear_bloqueo(p_habitaciones text[], p_desde date, p_hasta date, p_nota text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.reservas;
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede bloquear fechas.';
  end if;
  if p_desde is null or p_hasta is null or p_hasta <= p_desde or p_hasta - p_desde > 365
     or cardinality(public.cuartos_de(p_habitaciones)) = 0 then
    raise exception 'Revisa las fechas y la habitación.';
  end if;
  insert into public.reservas (codigo, estado, canal, es_bloqueo, entrada, salida, nombre, notas)
  values (public.codigo_nuevo(), 'confirmada', 'otro', true, p_desde, p_hasta,
          'Bloqueado', left(coalesce(p_nota, ''), 300))
  returning * into r;
  perform public.ocupar(r.id, public.cuartos_de(p_habitaciones), p_desde, p_hasta);
end;
$$;

-- ---------- Lo que ve el equipo ---------------------------------------
create function public.ficha_equipo(r public.reservas)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'qr', r.qr, 'codigo', r.codigo, 'estado', r.estado, 'canal', r.canal,
    'nombre', r.nombre, 'telefono', r.telefono, 'entrada', r.entrada, 'salida', r.salida,
    'adultos', r.adultos, 'ninos', r.ninos, 'mensaje', r.mensaje, 'notas', r.notas,
    'extras', coalesce(r.desglose -> 'extras', '[]'::jsonb),
    'total', r.total, 'pagado', r.pagado,
    'llegada_en', r.llegada_en, 'salida_en', r.salida_en,
    'habitaciones', public.nombres_habitaciones(r.id),
    'hoy', public.hoy_hotel(),
    'checkin',  (select to_jsonb(e) - 'hecho_por' from public.entregas e where e.reserva_id = r.id and e.tipo = 'checkin'),
    'checkout', (select to_jsonb(e) - 'hecho_por' from public.entregas e where e.reserva_id = r.id and e.tipo = 'checkout')
  );
$$;

-- Ocupación de un rango de días, para el calendario por habitaciones.
create function public.ocupacion(p_desde date, p_hasta date)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_personal() then
    raise exception 'No tienes permiso para ver esto.';
  end if;
  if p_desde is null or p_hasta is null or p_hasta <= p_desde or p_hasta - p_desde > 120 then
    raise exception 'Revisa las fechas.';
  end if;
  perform public.expirar_apartados();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'habitacion_id', x.habitacion_id, 'id', r.id, 'qr', r.qr, 'codigo', r.codigo,
             'nombre', r.nombre, 'estado', r.estado, 'canal', r.canal, 'es_bloqueo', r.es_bloqueo,
             'entrada', r.entrada, 'salida', r.salida, 'llegada_en', r.llegada_en,
             'salida_en', r.salida_en, 'personas', r.adultos + r.ninos)
           order by r.entrada)
      from public.reserva_habitaciones x join public.reservas r on r.id = x.reserva_id
     where x.ocupa and x.periodo && daterange(p_desde, p_hasta)
  ), '[]'::jsonb);
end;
$$;

-- El resumen del día: quién llega, quién sale y qué cuartos hay que alistar.
create function public.datos_del_dia(p_dia date)
returns jsonb language sql stable security definer set search_path = '' as $$
  with base as (
    select r.*, public.nombres_habitaciones(r.id) as cuartos
      from public.reservas r
     where not r.es_bloqueo and r.estado in ('pendiente', 'en_revision', 'confirmada')
  ), fila as (
    select b.id, jsonb_build_object(
      'qr', b.qr, 'codigo', b.codigo, 'nombre', b.nombre, 'telefono', b.telefono,
      'estado', b.estado, 'canal', b.canal, 'entrada', b.entrada, 'salida', b.salida,
      'personas', b.adultos + b.ninos, 'habitaciones', b.cuartos,
      'saldo', greatest(b.total - b.pagado, 0), 'llegada_en', b.llegada_en) as j
    from base b
  )
  select jsonb_build_object(
    'hoy', p_dia,
    'llegan', coalesce((select jsonb_agg(f.j order by b.nombre) from base b join fila f using (id)
                         where b.estado = 'confirmada' and b.entrada = p_dia and b.llegada_en is null), '[]'),
    'salen', coalesce((select jsonb_agg(f.j order by b.nombre) from base b join fila f using (id)
                        where b.estado = 'confirmada' and b.salida <= p_dia and b.llegada_en is not null), '[]'),
    'en_casa', coalesce((select jsonb_agg(f.j order by b.salida) from base b join fila f using (id)
                          where b.estado = 'confirmada' and b.llegada_en is not null and b.salida > p_dia), '[]'),
    'manana', coalesce((select jsonb_agg(f.j order by b.nombre) from base b join fila f using (id)
                         where b.estado = 'confirmada' and b.entrada = p_dia + 1), '[]'),
    'proximas', coalesce((select jsonb_agg(f.j order by b.entrada) from base b join fila f using (id)
                           where b.estado = 'confirmada' and b.entrada > p_dia + 1 and b.entrada <= p_dia + 30), '[]'),
    'por_revisar', coalesce((select jsonb_agg(f.j order by b.entrada) from base b join fila f using (id)
                              where b.estado = 'en_revision'), '[]'),
    'sin_pagar', coalesce((select jsonb_agg(f.j order by b.entrada) from base b join fila f using (id)
                            where b.estado = 'pendiente'), '[]')
  );
$$;

create function public.tablero()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_personal() then
    raise exception 'No tienes permiso para ver esto.';
  end if;
  perform public.expirar_apartados();
  return public.datos_del_dia(public.hoy_hotel()) || jsonb_build_object(
    'cuartos', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', h.id, 'nombre', h.nombre, 'zona', h.zona,
               'limpieza', coalesce(l.estado, 'lista'), 'nota', coalesce(l.nota, ''),
               'huesped', (select r.nombre from public.reserva_habitaciones x
                             join public.reservas r on r.id = x.reserva_id
                            where x.habitacion_id = h.id and x.ocupa and not r.es_bloqueo
                              and x.periodo @> public.hoy_hotel() and r.estado = 'confirmada' limit 1),
               'bloqueado', exists (select 1 from public.reserva_habitaciones x
                             join public.reservas r on r.id = x.reserva_id
                            where x.habitacion_id = h.id and x.ocupa and r.es_bloqueo
                              and x.periodo @> public.hoy_hotel()))
             order by h.orden)
        from public.habitaciones h left join public.limpieza l on l.habitacion_id = h.id
       where h.activa and cardinality(h.componentes) = 0
    ), '[]'::jsonb));
end;
$$;

create function public.marcar_limpieza(p_habitacion text, p_estado text, p_nota text default '')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_personal() then
    raise exception 'No tienes permiso para hacer esto.';
  end if;
  if p_estado not in ('lista', 'sucia', 'en_aseo', 'mantenimiento')
     or not exists (select 1 from public.habitaciones where id = p_habitacion) then
    raise exception 'Datos no válidos.';
  end if;
  insert into public.limpieza (habitacion_id, estado, nota, actualizado_en, actualizado_por)
  values (p_habitacion, p_estado, left(coalesce(p_nota, ''), 300), now(),
          coalesce((select email from auth.users where id = (select auth.uid())), ''))
  on conflict (habitacion_id) do update
    set estado = excluded.estado, nota = excluded.nota,
        actualizado_en = excluded.actualizado_en, actualizado_por = excluded.actualizado_por;
end;
$$;

-- ---------- Entrada y salida del huésped ------------------------------
create function public.entrega_buscar(p_qr uuid default null, p_codigo text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.reservas;
begin
  if not public.es_personal() then
    raise exception 'No tienes permiso para ver esto.';
  end if;
  perform public.expirar_apartados();
  select * into r from public.reservas x
   where not x.es_bloqueo and (x.qr = p_qr or x.codigo = upper(trim(p_codigo)));
  if r.id is null then
    return null;
  end if;
  return public.ficha_equipo(r);
end;
$$;

create function public.registrar_entrega(p_reserva uuid, p_tipo text, p_datos jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r          public.reservas;
  v_lista    jsonb := '[]'::jsonb;
  v_item     jsonb;
  v_fotos    text[] := '{}';
  v_foto     text;
  v_personas integer;
  v_saldo    integer;
begin
  if not public.es_personal() then
    raise exception 'No tienes permiso para hacer esto.';
  end if;
  if p_tipo not in ('checkin', 'checkout') or p_datos is null or char_length(p_datos::text) > 40000 then
    raise exception 'Datos no válidos.';
  end if;
  select * into r from public.reservas where id = p_reserva for update;
  if r.id is null or r.es_bloqueo then
    raise exception 'No encontramos esa reserva.';
  end if;
  if r.estado <> 'confirmada' then
    raise exception 'Solo se puede registrar en una reserva confirmada.';
  end if;
  if exists (select 1 from public.entregas where reserva_id = r.id and tipo = p_tipo) then
    raise exception 'Esto ya estaba registrado.';
  end if;
  if p_tipo = 'checkout' and r.llegada_en is null then
    raise exception 'Primero registra la entrada.';
  end if;
  begin
    v_personas := coalesce((p_datos ->> 'personas')::integer, 0);
    v_saldo    := coalesce((p_datos ->> 'saldo_recibido')::integer, 0);
  exception when others then
    raise exception 'Revisa los números.';
  end;
  if v_personas not between 0 and 80 or v_saldo < 0 or v_saldo > greatest(r.total - r.pagado, 0) then
    raise exception 'Revisa los números.';
  end if;

  if jsonb_typeof(p_datos -> 'lista') = 'array' then
    if jsonb_array_length(p_datos -> 'lista') > 80 then
      raise exception 'La lista es demasiado larga.';
    end if;
    for v_item in select * from jsonb_array_elements(p_datos -> 'lista') loop
      v_lista := v_lista || jsonb_build_object(
        'area', left(coalesce(v_item ->> 'area', ''), 40),
        'nombre', left(coalesce(v_item ->> 'nombre', ''), 80),
        'ok', coalesce(v_item ->> 'ok', '') = 'true',
        'nota', left(coalesce(v_item ->> 'nota', ''), 300));
    end loop;
  end if;
  if jsonb_array_length(v_lista) = 0 then
    raise exception 'Revisa la lista antes de guardar.';
  end if;

  if jsonb_typeof(p_datos -> 'fotos') = 'array' then
    if jsonb_array_length(p_datos -> 'fotos') > 20 then
      raise exception 'Máximo 20 fotos.';
    end if;
    for v_foto in select * from jsonb_array_elements_text(p_datos -> 'fotos') loop
      if v_foto !~ ('^' || r.id::text || '/' || p_tipo || '-[0-9a-f-]{36}\.jpg$')
         or not exists (select 1 from storage.objects where bucket_id = 'entregas' and name = v_foto) then
        raise exception 'Una de las fotos no se subió bien. Vuelve a tomarla.';
      end if;
      v_fotos := v_fotos || v_foto;
    end loop;
  end if;

  insert into public.entregas (reserva_id, tipo, hecho_por, hecho_por_correo, personas, lista, fotos, notas, saldo_recibido)
  values (r.id, p_tipo, (select auth.uid()),
          coalesce((select email from auth.users where id = (select auth.uid())), ''),
          v_personas, v_lista, v_fotos, left(trim(coalesce(p_datos ->> 'notas', '')), 1000), v_saldo);

  if p_tipo = 'checkin' then
    update public.reservas set llegada_en = now(), pagado = pagado + v_saldo
     where id = r.id returning * into r;
  else
    update public.reservas set salida_en = now(), estado = 'completada', pagado = pagado + v_saldo
     where id = r.id returning * into r;
    -- Al salir, sus cuartos quedan por asear.
    insert into public.limpieza (habitacion_id, estado, actualizado_en)
    select habitacion_id, 'sucia', now() from public.reserva_habitaciones where reserva_id = r.id
    on conflict (habitacion_id) do update set estado = 'sucia', actualizado_en = now();
  end if;
  return public.ficha_equipo(r);
end;
$$;

-- ---------- El equipo ---------------------------------------------------
create function public.equipo()
returns table (user_id uuid, correo text, nombre text, telefono text, avisos boolean, rol text)
language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede ver el equipo.';
  end if;
  return query
    select x.user_id, u.email::text, x.nombre, x.telefono, x.avisos, x.rol
      from (
        select a.user_id, a.nombre, a.telefono, a.avisos,
               case when a.es_dueno then 'dueno' else 'administrador' end as rol
          from public.admins a
        union all
        select p.user_id, p.nombre, p.telefono, p.avisos, 'trabajador'
          from public.personal p
         where not exists (select 1 from public.admins a where a.user_id = p.user_id)
      ) x
      join auth.users u on u.id = x.user_id
     order by array_position(array['dueno', 'administrador', 'trabajador'], x.rol), x.nombre, u.email;
end;
$$;

create function public.editar_persona(p_user uuid, p_nombre text, p_telefono text, p_avisos boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede cambiar al equipo.';
  end if;
  if char_length(trim(coalesce(p_nombre, ''))) > 60 then
    raise exception 'El nombre es demasiado largo.';
  end if;
  if coalesce(p_telefono, '') !~ '^([0-9]{10,15})?$' then
    raise exception 'Revisa el número de WhatsApp.';
  end if;
  if exists (select 1 from public.admins a where a.user_id = p_user) then
    if p_user <> (select auth.uid()) and not public.es_dueno() then
      raise exception 'Solo el dueño puede cambiar a un administrador.';
    end if;
    update public.admins set nombre = trim(coalesce(p_nombre, '')), telefono = coalesce(p_telefono, ''),
           avisos = coalesce(p_avisos, true) where user_id = p_user;
  else
    update public.personal set nombre = trim(coalesce(p_nombre, '')), telefono = coalesce(p_telefono, ''),
           avisos = coalesce(p_avisos, true) where user_id = p_user;
  end if;
end;
$$;

-- ---------- Notificaciones en el celular ------------------------------
create function public.guardar_suscripcion(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_personal() then
    raise exception 'Solo el equipo recibe avisos.';
  end if;
  -- Solo los servicios de notificaciones de los navegadores.
  if p_endpoint is null or p_endpoint !~ '^https://([a-z0-9-]+\.)*(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)/' then
    raise exception 'Este navegador no admite avisos.';
  end if;
  insert into public.push_suscripciones (endpoint, user_id, p256dh, auth)
  values (p_endpoint, (select auth.uid()), p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
  delete from public.push_suscripciones
   where user_id = (select auth.uid())
     and endpoint not in (select endpoint from public.push_suscripciones
                           where user_id = (select auth.uid()) order by creado_en desc limit 6);
end;
$$;

create function public.borrar_suscripcion(p_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from public.push_suscripciones where endpoint = p_endpoint and user_id = (select auth.uid());
$$;

create function public.clave_avisos()
returns text language sql stable security definer set search_path = '' as $$
  select vapid_publica from public.secretos where id = 1;
$$;

-- ---------- Canales: traer reservas de Booking, Airbnb, Google --------
create function public.importar_eventos(p_feed uuid, p_eventos jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  f           public.canales;
  r           public.reservas;
  ev          jsonb;
  v_cuartos   text[];
  v_uid       text;
  v_entrada   date;
  v_salida    date;
  v_nombre    text;
  v_vistos    text[] := '{}';
  v_nuevas    integer := 0;
  v_cambiadas integer := 0;
  v_canceladas integer := 0;
  v_cruces    integer := 0;
  v_nuevos_cruces jsonb := '[]'::jsonb;
begin
  select * into f from public.canales where id = p_feed;
  if f.id is null or jsonb_typeof(p_eventos) <> 'array' or jsonb_array_length(p_eventos) > 1000 then
    raise exception 'Datos no válidos.';
  end if;
  perform public.expirar_apartados();
  v_cuartos := public.cuartos_de(array[f.habitacion_id]);

  for ev in select * from jsonb_array_elements(p_eventos) loop
    begin
      v_uid := left(ev ->> 'uid', 200);
      v_entrada := (ev ->> 'entrada')::date;
      v_salida := (ev ->> 'salida')::date;
    exception when others then
      continue;
    end;
    continue when v_uid is null or v_entrada is null or v_salida is null or v_salida <= v_entrada
              or v_salida <= public.hoy_hotel() or v_entrada > public.hoy_hotel() + 730
              or v_salida - v_entrada > 400;
    v_vistos := v_vistos || v_uid;
    v_nombre := left(coalesce(nullif(trim(ev ->> 'resumen'), ''), initcap(f.canal)), 80);

    select * into r from public.reservas where feed_id = f.id and canal_uid = v_uid;
    if r.id is not null then
      if r.entrada <> v_entrada or r.salida <> v_salida or r.estado = 'cancelada' then
        begin
          update public.reservas set entrada = v_entrada, salida = v_salida, estado = 'confirmada' where id = r.id;
          v_cambiadas := v_cambiadas + 1;
        exception when exclusion_violation then
          v_cruces := v_cruces + 1;
          insert into public.conflictos (feed_id, canal_uid, habitacion_id, entrada, salida, detalle)
          values (f.id, v_uid, f.habitacion_id, v_entrada, v_salida, 'Cambió de fechas y ahora se cruza con otra reserva.')
          on conflict do nothing;
        end;
      end if;
      continue;
    end if;

    -- Si esas noches ya están ocupadas por completo, es el eco de una
    -- reserva nuestra que el canal copió. No se duplica.
    continue when not exists (
      select 1 from unnest(v_cuartos) c, generate_series(v_entrada, v_salida - 1, interval '1 day') d
       where not exists (select 1 from public.reserva_habitaciones x
                          where x.habitacion_id = c and x.ocupa and x.periodo @> d::date));

    begin
      insert into public.reservas (codigo, estado, canal, feed_id, canal_uid, entrada, salida, nombre, confirmado_en)
      values (public.codigo_nuevo(), 'confirmada', f.canal, f.id, v_uid, v_entrada, v_salida, v_nombre, now())
      returning * into r;
      insert into public.reserva_habitaciones (reserva_id, habitacion_id, periodo)
      select r.id, u, daterange(v_entrada, v_salida) from unnest(v_cuartos) u;
      v_nuevas := v_nuevas + 1;
    exception when exclusion_violation then
      v_cruces := v_cruces + 1;
      insert into public.conflictos (feed_id, canal_uid, habitacion_id, entrada, salida, detalle)
      values (f.id, v_uid, f.habitacion_id, v_entrada, v_salida,
              'Llegó de ' || f.canal || ' y se cruza con una reserva que ya existía.')
      on conflict do nothing;
      if found then
        v_nuevos_cruces := v_nuevos_cruces || jsonb_build_object(
          'habitacion', f.habitacion_id, 'entrada', v_entrada, 'salida', v_salida, 'canal', f.canal);
      end if;
    end;
  end loop;

  -- Lo que ya no aparece en el canal se canceló allá.
  update public.reservas set estado = 'cancelada'
   where feed_id = f.id and estado = 'confirmada' and entrada > public.hoy_hotel()
     and not (canal_uid = any (v_vistos));
  get diagnostics v_canceladas = row_count;
  update public.conflictos set resuelto = true
   where feed_id = f.id and not resuelto and not (canal_uid = any (v_vistos));

  update public.canales set ultima_sync = now(), ultimo_error = '', eventos = cardinality(v_vistos)
   where id = f.id;
  return jsonb_build_object('nuevas', v_nuevas, 'cambiadas', v_cambiadas,
    'canceladas', v_canceladas, 'cruces', v_cruces, 'nuevos_cruces', v_nuevos_cruces);
end;
$$;

-- ---------- Canales: que otros calendarios lean este ------------------
create function public.eventos_calendario(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.calendarios;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    return null;
  end if;
  select * into c from public.calendarios where token = p_token;
  if c.id is null then
    return null;
  end if;
  perform public.expirar_apartados();

  if c.id = 'todas' then
    -- El calendario privado del dueño: con nombres.
    return jsonb_build_object('titulo', 'Casa Baquero · Reservas', 'eventos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'uid', r.id, 'entrada', r.entrada, 'salida', r.salida,
        'titulo', (select string_agg(x.habitacion_id, ', ' order by x.habitacion_id)
                     from public.reserva_habitaciones x where x.reserva_id = r.id)
                  || ' · ' || r.nombre || case when r.estado = 'confirmada' then '' else ' (sin confirmar)' end,
        'detalle', concat_ws(' · ', r.codigo, r.canal, nullif(r.telefono, ''),
                             nullif((r.adultos + r.ninos)::text, '0') || ' personas')) order by r.entrada)
      from public.reservas r
     where r.estado in ('pendiente', 'en_revision', 'confirmada', 'completada')
       and r.salida > public.hoy_hotel() - 60), '[]'::jsonb));
  end if;

  -- Para Booking o Airbnb: solo fechas ocupadas, sin ningún dato personal.
  return jsonb_build_object('titulo', 'Casa Baquero · ' || c.id, 'eventos', coalesce((
    select jsonb_agg(jsonb_build_object(
      'uid', r.id::text || '-' || lower(x.periodo)::text,
      'entrada', lower(x.periodo), 'salida', upper(x.periodo),
      'titulo', 'No disponible', 'detalle', '') order by x.periodo)
      from public.reserva_habitaciones x join public.reservas r on r.id = x.reserva_id
     where x.ocupa and upper(x.periodo) > public.hoy_hotel()
       and x.habitacion_id = any (public.cuartos_de(array[c.id]))), '[]'::jsonb));
end;
$$;

-- ---------- Solo el servidor ------------------------------------------
create function public.cuenta_por_correo(p_correo text)
returns table (id uuid, es_dueno boolean, es_admin boolean, es_trabajador boolean)
language sql stable security definer set search_path = '' as $$
  select u.id,
         exists (select 1 from public.admins a where a.user_id = u.id and a.es_dueno),
         exists (select 1 from public.admins a where a.user_id = u.id),
         exists (select 1 from public.personal p where p.user_id = u.id)
    from auth.users u where lower(u.email) = lower(trim(p_correo));
$$;

create function public.cerrar_sesiones(p_user uuid)
returns void language sql security definer set search_path = '' as $$
  delete from auth.sessions where user_id = p_user;
$$;

create function public.resumen_dia()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public.expirar_apartados();
  return public.datos_del_dia(public.hoy_hotel()) || jsonb_build_object(
    'cruces', (select count(*) from public.conflictos where not resuelto),
    'por_asear', coalesce((select jsonb_agg(h.nombre order by h.orden)
                   from public.limpieza l join public.habitaciones h on h.id = l.habitacion_id
                  where l.estado = 'sucia'), '[]'::jsonb));
end;
$$;

-- ---------- Archivos ----------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('comprobantes', 'comprobantes', false, 5242880, array['image/jpeg', 'image/png', 'application/pdf']),
  ('entregas', 'entregas', false, 5242880, array['image/jpeg']),
  ('fotos', 'fotos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create policy comprobantes_subir on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'comprobantes' and public.puede_subir_comprobante(split_part(name, '/', 1)));
create policy comprobantes_ver on storage.objects for select to authenticated
  using (bucket_id = 'comprobantes' and public.es_admin());
create policy entregas_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'entregas' and public.es_personal());
create policy entregas_ver on storage.objects for select to authenticated
  using (bucket_id = 'entregas' and public.es_personal());
create policy entregas_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'entregas' and public.es_admin());
create policy fotos_gestionar on storage.objects for all to authenticated
  using (bucket_id = 'fotos' and public.es_admin())
  with check (bucket_id = 'fotos' and public.es_admin());

-- ---------- Permisos ----------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;

-- Cualquiera (la página)
grant execute on function public.cotizar(jsonb)                   to anon, authenticated;
grant execute on function public.disponibilidad()                 to anon, authenticated;
grant execute on function public.crear_reserva(jsonb)             to anon, authenticated;
grant execute on function public.consultar_reserva(text, text)    to anon, authenticated;
grant execute on function public.reserva_por_token(uuid)          to anon, authenticated;
grant execute on function public.verificar_qr(uuid)               to anon, authenticated;
grant execute on function public.adjuntar_comprobante(uuid, text) to anon, authenticated;
grant execute on function public.puede_subir_comprobante(text)    to anon, authenticated;
grant execute on function public.es_admin()                       to anon, authenticated;
grant execute on function public.es_personal()                    to anon, authenticated;

-- Con sesión (cada función comprueba el rol por dentro)
grant execute on function public.es_dueno()                                  to authenticated;
grant execute on function public.registrar_manual(jsonb)                     to authenticated;
grant execute on function public.crear_bloqueo(text[], date, date, text)     to authenticated;
grant execute on function public.ocupacion(date, date)                       to authenticated;
grant execute on function public.tablero()                                   to authenticated;
grant execute on function public.marcar_limpieza(text, text, text)           to authenticated;
grant execute on function public.entrega_buscar(uuid, text)                  to authenticated;
grant execute on function public.registrar_entrega(uuid, text, jsonb)        to authenticated;
grant execute on function public.equipo()                                    to authenticated;
grant execute on function public.editar_persona(uuid, text, text, boolean)   to authenticated;
grant execute on function public.guardar_suscripcion(text, text, text)       to authenticated;
grant execute on function public.borrar_suscripcion(text)                    to authenticated;
grant execute on function public.clave_avisos()                              to authenticated;
grant execute on function public.expirar_apartados()                         to authenticated;

-- Solo el servidor
grant execute on function public.importar_eventos(uuid, jsonb)   to service_role;
grant execute on function public.eventos_calendario(text)        to service_role;
grant execute on function public.cuenta_por_correo(text)         to service_role;
grant execute on function public.cerrar_sesiones(uuid)           to service_role;
grant execute on function public.resumen_dia()                   to service_role;
grant execute on function public.expirar_apartados()             to service_role;
