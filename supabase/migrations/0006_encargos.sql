-- Tareas que el dueño (o un administrador) reparte al equipo, el aseo que se
-- anota solo, y la opción de que el huésped cancele un apartado sin pagar.

create table public.tareas (
  id            uuid primary key default gen_random_uuid(),
  titulo        text not null check (char_length(titulo) between 1 and 120),
  nota          text not null default '' check (char_length(nota) <= 500),
  habitacion_id text references public.habitaciones (id) on delete set null,
  es_aseo       boolean not null default false,
  -- Sin nadie asignado: la puede hacer cualquiera del equipo.
  asignada_a    uuid references auth.users (id) on delete set null,
  fecha         date not null,
  diaria        boolean not null default false,
  -- La tarea de la que salió, cuando se repite todos los días.
  viene_de      uuid references public.tareas (id) on delete set null,
  hecha_en      timestamptz,
  hecha_por     uuid references auth.users (id) on delete set null,
  creada_en     timestamptz not null default now()
);
create index tareas_pendientes on public.tareas (fecha) where hecha_en is null;
-- Un solo aseo pendiente por cuarto.
create unique index tareas_un_aseo on public.tareas (habitacion_id) where es_aseo and hecha_en is null;

-- Nadie toca la tabla directamente: todo pasa por las funciones de abajo.
alter table public.tareas enable row level security;
revoke all on public.tareas from anon, authenticated;

create function public.nombre_de(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select nullif(a.nombre, '') from public.admins a where a.user_id = p_user),
    (select nullif(p.nombre, '') from public.personal p where p.user_id = p_user),
    (select split_part(u.email, '@', 1) from auth.users u where u.id = p_user),
    '');
$$;

-- El administrador ve todo; cada trabajador, lo suyo y lo que no es de nadie.
create function public.tareas_lista()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_yo    uuid := (select auth.uid());
  v_admin boolean := public.es_admin();
  v_hoy   date := public.hoy_hotel();
begin
  if not public.es_personal() then
    raise exception 'No tienes permiso para ver esto.';
  end if;
  return jsonb_build_object(
    'hoy', v_hoy,
    'tareas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', t.id, 'titulo', t.titulo, 'nota', t.nota,
               'habitacion_id', t.habitacion_id,
               'habitacion', (select h.nombre from public.habitaciones h where h.id = t.habitacion_id),
               'es_aseo', t.es_aseo, 'fecha', t.fecha, 'diaria', t.diaria,
               'asignada_a', t.asignada_a,
               'asignada_nombre', case when t.asignada_a is null then '' else public.nombre_de(t.asignada_a) end,
               'mia', coalesce(t.asignada_a = v_yo, false),
               'hecha', t.hecha_en is not null,
               'hecha_por', case when t.hecha_por is null then '' else public.nombre_de(t.hecha_por) end)
             order by t.hecha_en nulls first, t.fecha, t.es_aseo desc, t.creada_en)
        from public.tareas t
       where (v_admin or t.asignada_a = v_yo or t.asignada_a is null)
         and ((t.hecha_en is null and t.fecha <= v_hoy + 14)
              or (t.hecha_en at time zone 'America/Bogota')::date = v_hoy)
    ), '[]'::jsonb));
end;
$$;

create function public.guardar_tarea(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id     uuid;
  v_titulo text;
  v_nota   text;
  v_cuarto text;
  v_quien  uuid;
  v_fecha  date;
  v_diaria boolean;
  v_aseo   boolean;
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede repartir tareas.';
  end if;
  if p is null or char_length(p::text) > 3000 then
    raise exception 'Datos no válidos.';
  end if;
  begin
    v_id     := nullif(p ->> 'id', '')::uuid;
    v_quien  := nullif(p ->> 'asignada_a', '')::uuid;
    v_fecha  := coalesce(nullif(p ->> 'fecha', '')::date, public.hoy_hotel());
    v_diaria := coalesce((p ->> 'diaria')::boolean, false);
    v_aseo   := coalesce((p ->> 'es_aseo')::boolean, false);
  exception when others then
    raise exception 'Datos no válidos.';
  end;
  v_titulo := trim(coalesce(p ->> 'titulo', ''));
  v_nota   := trim(coalesce(p ->> 'nota', ''));
  v_cuarto := nullif(p ->> 'habitacion_id', '');

  if char_length(v_titulo) not between 1 and 120 then
    raise exception 'Escribe qué hay que hacer.';
  end if;
  if char_length(v_nota) > 500 then
    raise exception 'La nota es demasiado larga.';
  end if;
  if v_cuarto is not null and not exists (select 1 from public.habitaciones where id = v_cuarto) then
    raise exception 'Esa habitación no existe.';
  end if;
  if v_quien is not null
     and not exists (select 1 from public.admins where user_id = v_quien)
     and not exists (select 1 from public.personal where user_id = v_quien) then
    raise exception 'Esa persona ya no está en el equipo.';
  end if;
  if v_fecha < public.hoy_hotel() - 30 or v_fecha > public.hoy_hotel() + 365 then
    raise exception 'Revisa la fecha.';
  end if;
  -- El aseo siempre es de un cuarto.
  v_aseo := v_aseo and v_cuarto is not null;

  -- Si ese cuarto ya tenía un aseo pendiente, se actualiza ese.
  if v_id is null and v_aseo then
    select id into v_id from public.tareas where habitacion_id = v_cuarto and es_aseo and hecha_en is null;
  end if;

  if v_id is null then
    if (select count(*) from public.tareas where hecha_en is null) >= 300 then
      raise exception 'Hay demasiadas tareas pendientes. Termina o borra algunas.';
    end if;
    insert into public.tareas (titulo, nota, habitacion_id, es_aseo, asignada_a, fecha, diaria)
    values (v_titulo, v_nota, v_cuarto, v_aseo, v_quien, v_fecha, v_diaria)
    returning id into v_id;
  else
    update public.tareas
       set titulo = v_titulo, nota = v_nota, habitacion_id = v_cuarto, es_aseo = v_aseo,
           asignada_a = v_quien, fecha = v_fecha, diaria = v_diaria
     where id = v_id;
    if not found then
      raise exception 'Esa tarea ya no existe.';
    end if;
  end if;
  return v_id;
end;
$$;

-- Cambiar solo quién la hace.
create function public.asignar_tarea(p_id uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede repartir tareas.';
  end if;
  if p_user is not null
     and not exists (select 1 from public.admins where user_id = p_user)
     and not exists (select 1 from public.personal where user_id = p_user) then
    raise exception 'Esa persona ya no está en el equipo.';
  end if;
  update public.tareas set asignada_a = p_user where id = p_id;
end;
$$;

create function public.marcar_tarea(p_id uuid, p_hecha boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  t    public.tareas;
  v_yo uuid := (select auth.uid());
begin
  if not public.es_personal() then
    raise exception 'No tienes permiso para hacer esto.';
  end if;
  select * into t from public.tareas where id = p_id for update;
  if t.id is null then
    raise exception 'Esa tarea ya no existe.';
  end if;
  if not public.es_admin() and t.asignada_a is not null and t.asignada_a <> v_yo then
    raise exception 'Esa tarea es de otra persona.';
  end if;

  if p_hecha and t.hecha_en is null then
    update public.tareas set hecha_en = now(), hecha_por = v_yo where id = t.id;
    if t.es_aseo and t.habitacion_id is not null then
      insert into public.limpieza (habitacion_id, estado, actualizado_en, actualizado_por)
      values (t.habitacion_id, 'lista', now(), public.nombre_de(v_yo))
      on conflict (habitacion_id) do update
        set estado = 'lista', actualizado_en = now(), actualizado_por = excluded.actualizado_por;
    end if;
    if t.diaria then
      insert into public.tareas (titulo, nota, habitacion_id, es_aseo, asignada_a, fecha, diaria, viene_de)
      values (t.titulo, t.nota, t.habitacion_id, t.es_aseo, t.asignada_a,
              greatest(t.fecha, public.hoy_hotel()) + 1, true, t.id)
      on conflict do nothing;
    end if;

  elsif not p_hecha and t.hecha_en is not null then
    -- Deshacer un toque por error.
    delete from public.tareas where viene_de = t.id and hecha_en is null;
    if t.es_aseo and t.habitacion_id is not null then
      if exists (select 1 from public.tareas
                  where habitacion_id = t.habitacion_id and es_aseo and hecha_en is null) then
        raise exception 'Ese cuarto ya tiene otro aseo pendiente.';
      end if;
      update public.tareas set hecha_en = null, hecha_por = null where id = t.id;
      update public.limpieza set estado = 'sucia', actualizado_en = now() where habitacion_id = t.habitacion_id;
    else
      update public.tareas set hecha_en = null, hecha_por = null where id = t.id;
    end if;
  end if;
end;
$$;

create function public.borrar_tarea(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede borrar tareas.';
  end if;
  delete from public.tareas where id = p_id;
end;
$$;

-- Cuando un cuarto queda por asear, la tarea se anota sola. Cuando queda
-- listo, se da por hecha.
create function public.aseo_automatico()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.estado = 'sucia' then
    insert into public.tareas (titulo, habitacion_id, es_aseo, fecha)
    select 'Asear ' || h.nombre, h.id, true, public.hoy_hotel()
      from public.habitaciones h where h.id = new.habitacion_id
    on conflict (habitacion_id) where es_aseo and hecha_en is null do nothing;
  elsif new.estado = 'lista' then
    update public.tareas set hecha_en = now(), hecha_por = (select auth.uid())
     where habitacion_id = new.habitacion_id and es_aseo and hecha_en is null;
  end if;
  return new;
end;
$$;
create trigger limpieza_tarea after insert or update of estado on public.limpieza
  for each row execute function public.aseo_automatico();

-- Los cuartos que ya estaban por asear.
insert into public.tareas (titulo, habitacion_id, es_aseo, fecha)
select 'Asear ' || h.nombre, h.id, true, public.hoy_hotel()
  from public.limpieza l join public.habitaciones h on h.id = l.habitacion_id
 where l.estado = 'sucia';

-- ---------- El huésped cambia de opinión ------------------------------
-- Solo con su enlace secreto y solo si todavía no ha enviado ningún pago.
create function public.cancelar_apartado(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.reservas;
begin
  perform public.frenar('cancelar', 10, interval '1 hour',
    'Demasiados intentos. Escríbenos por WhatsApp.');
  update public.reservas set estado = 'cancelada'
   where token = p_token and estado = 'pendiente' and pagado = 0 and not es_bloqueo
  returning * into r;
  if r.id is null then
    raise exception 'Esta reserva ya no se puede cancelar desde aquí. Escríbenos por WhatsApp.';
  end if;
  return public.ficha_huesped(r);
end;
$$;

-- ---------- Permisos ---------------------------------------------------
revoke execute on function public.nombre_de(uuid)           from public, anon, authenticated;
revoke execute on function public.aseo_automatico()         from public, anon, authenticated;
revoke execute on function public.tareas_lista()            from public, anon, authenticated;
revoke execute on function public.guardar_tarea(jsonb)      from public, anon, authenticated;
revoke execute on function public.asignar_tarea(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.marcar_tarea(uuid, boolean) from public, anon, authenticated;
revoke execute on function public.borrar_tarea(uuid)        from public, anon, authenticated;
revoke execute on function public.cancelar_apartado(uuid)   from public, anon, authenticated;

grant execute on function public.tareas_lista()             to authenticated;
grant execute on function public.guardar_tarea(jsonb)       to authenticated;
grant execute on function public.asignar_tarea(uuid, uuid)  to authenticated;
grant execute on function public.marcar_tarea(uuid, boolean) to authenticated;
grant execute on function public.borrar_tarea(uuid)         to authenticated;
grant execute on function public.cancelar_apartado(uuid)    to anon, authenticated;
