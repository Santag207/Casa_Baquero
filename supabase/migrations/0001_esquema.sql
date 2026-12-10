-- =====================================================================
-- 0001 · Finca Hotel Casa Baquero: tablas y permisos
--
-- Regla de oro: el público no lee ni escribe reservas directamente.
-- Todo lo que viene de la página pasa por funciones que validan.
-- =====================================================================

create extension if not exists btree_gist with schema extensions;

-- ---------- Quién es quién --------------------------------------------
create table public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  es_dueno   boolean not null default false,
  nombre     text not null default '' check (char_length(nombre) <= 60),
  telefono   text not null default '' check (telefono ~ '^([0-9]{10,15})?$'),
  avisos     boolean not null default true,
  creado_en  timestamptz not null default now()
);
create unique index admins_un_solo_dueno on public.admins (es_dueno) where es_dueno;

create table public.personal (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  nombre     text not null default '' check (char_length(nombre) <= 60),
  telefono   text not null default '' check (telefono ~ '^([0-9]{10,15})?$'),
  avisos     boolean not null default true,
  creado_en  timestamptz not null default now()
);

-- La primera cuenta administradora es la del dueño, y no se puede eliminar.
create function public.primer_admin_es_dueno()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.admins where es_dueno) then
    new.es_dueno := true;
  end if;
  return new;
end;
$$;
create trigger admins_primer_dueno before insert on public.admins
  for each row execute function public.primer_admin_es_dueno();

create function public.proteger_dueno()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'TRUNCATE' then
    raise exception 'La cuenta del dueño no se puede eliminar.';
  end if;
  if tg_op = 'DELETE' then
    if old.es_dueno then
      raise exception 'La cuenta del dueño no se puede eliminar.';
    end if;
    return old;
  end if;
  if old.es_dueno and (not new.es_dueno or new.user_id <> old.user_id) then
    raise exception 'La cuenta del dueño no se puede cambiar.';
  end if;
  return new;
end;
$$;
create trigger admins_proteger_dueno before update or delete on public.admins
  for each row execute function public.proteger_dueno();
create trigger admins_no_vaciar before truncate on public.admins
  for each statement execute function public.proteger_dueno();

-- Un token válido no basta: la sesión debe seguir abierta y tener < 12 horas.
create function public.sesion_vigente()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.sessions s
     where s.id = nullif((select auth.jwt()) ->> 'session_id', '')::uuid
       and s.user_id = (select auth.uid())
       and s.created_at > now() - interval '12 hours'
       and (s.not_after is null or s.not_after > now())
  );
$$;

create function public.es_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()))
     and public.sesion_vigente();
$$;

create function public.es_dueno()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()) and es_dueno)
     and public.sesion_vigente();
$$;

create function public.es_personal()
returns boolean language sql stable security definer set search_path = '' as $$
  select (exists (select 1 from public.admins   where user_id = (select auth.uid()))
       or exists (select 1 from public.personal where user_id = (select auth.uid())))
     and public.sesion_vigente();
$$;

-- ---------- Ajustes ---------------------------------------------------
create table public.ajustes (
  id                  smallint primary key default 1 check (id = 1),
  whatsapp            text not null default '573108188183' check (whatsapp ~ '^[0-9]{10,15}$'),
  url_sitio           text not null default '' check (url_sitio ~ '^(https?://[A-Za-z0-9.\-]+(:[0-9]{1,5})?)?$'),
  iva_porcentaje      integer not null default 19 check (iva_porcentaje between 0 and 30),
  anticipo_porcentaje integer not null default 50 check (anticipo_porcentaje between 0 and 100),
  horas_apartado      integer not null default 24 check (horas_apartado between 1 and 168),
  max_noches          integer not null default 30 check (max_noches between 1 and 90),
  hora_entrada        text not null default '3:00 p.m.' check (char_length(hora_entrada) <= 20),
  hora_salida         text not null default '1:00 p.m.' check (char_length(hora_salida) <= 20)
);
insert into public.ajustes (id) values (1);

-- Privado: cómo paga el huésped y a dónde se le avisa al hotel.
create table public.datos_pago (
  id              smallint primary key default 1 check (id = 1),
  instrucciones   text not null default '' check (char_length(instrucciones) <= 2000),
  correo_avisos   text not null default '' check (char_length(correo_avisos) <= 120),
  telefono_avisos text not null default '' check (telefono_avisos ~ '^([0-9]{10,15})?$')
);
insert into public.datos_pago (id) values (1);

-- ---------- Habitaciones ----------------------------------------------
create table public.habitaciones (
  id           text primary key check (id ~ '^[a-z0-9-]{1,20}$'),
  nombre       text not null check (char_length(nombre) between 1 and 60),
  zona         text not null default '' check (char_length(zona) <= 40),
  capacidad    integer not null check (capacidad between 1 and 20),
  camas        text not null default '' check (char_length(camas) <= 200),
  resumen      text not null default '' check (char_length(resumen) <= 300),
  descripcion  text not null default '' check (char_length(descripcion) <= 2000),
  comodidades  text[] not null default '{}',
  fotos        text[] not null default '{}',
  precio_baja  integer not null check (precio_baja >= 0),
  precio_media integer not null check (precio_media >= 0),
  precio_alta  integer not null check (precio_alta >= 0),
  -- Si no está vacío, reservarla ocupa esas habitaciones (la cabaña completa).
  componentes  text[] not null default '{}',
  orden        integer not null default 0,
  activa       boolean not null default true
);

-- Estado interno de cada cuarto (no es público).
create table public.limpieza (
  habitacion_id   text primary key references public.habitaciones (id) on delete cascade,
  estado          text not null default 'lista'
                  check (estado in ('lista', 'sucia', 'en_aseo', 'mantenimiento')),
  nota            text not null default '' check (char_length(nota) <= 300),
  actualizado_en  timestamptz not null default now(),
  actualizado_por text not null default ''
);

-- ---------- Temporadas ------------------------------------------------
-- Lo que no esté aquí es temporada baja.
create table public.temporadas (
  id     uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 1 and 60),
  nivel  text not null check (nivel in ('media', 'alta')),
  desde  date not null,
  hasta  date not null,
  check (hasta >= desde and hasta - desde <= 400)
);

-- ---------- Extras ----------------------------------------------------
create table public.extras (
  id           text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  categoria    text not null check (categoria in ('comida', 'decoracion', 'servicio')),
  nombre       text not null check (char_length(nombre) between 1 and 60),
  descripcion  text not null default '' check (char_length(descripcion) <= 300),
  precio       integer not null check (precio >= 0),
  -- persona y unidad: se paga una vez. noche: se multiplica por las noches.
  unidad       text not null check (unidad in ('unidad', 'persona', 'noche')),
  maximo       integer not null default 10 check (maximo between 1 and 50),
  cupo         integer not null default 0 check (cupo between 0 and 4), -- personas que agrega (camas)
  habitaciones text[] not null default '{}', -- vacío = disponible para todas
  activo       boolean not null default true,
  orden        integer not null default 0
);

-- ---------- Canales externos ------------------------------------------
create table public.canales (
  id             uuid primary key default gen_random_uuid(),
  habitacion_id  text not null references public.habitaciones (id) on delete cascade,
  canal          text not null check (canal in ('booking', 'airbnb', 'expedia', 'google', 'otro')),
  url            text not null check (url ~ '^https://' and char_length(url) <= 500),
  activo         boolean not null default true,
  ultima_sync    timestamptz,
  ultimo_error   text not null default '',
  eventos        integer not null default 0,
  creado_en      timestamptz not null default now()
);

-- Direcciones secretas para que otros calendarios lean este.
create table public.calendarios (
  id    text primary key, -- id de habitación, o 'todas'
  token text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);

-- ---------- Reservas --------------------------------------------------
create table public.reservas (
  id             uuid primary key default gen_random_uuid(),
  codigo         text not null unique,
  token          uuid not null unique default gen_random_uuid(), -- secreto del huésped
  qr             uuid not null unique default gen_random_uuid(),
  estado         text not null default 'pendiente'
                 check (estado in ('pendiente', 'en_revision', 'confirmada', 'completada', 'cancelada', 'vencida')),
  canal          text not null default 'web'
                 check (canal in ('web', 'whatsapp', 'telefono', 'presencial', 'booking', 'airbnb', 'expedia', 'google', 'otro')),
  es_bloqueo     boolean not null default false,
  feed_id        uuid references public.canales (id) on delete set null,
  canal_uid      text,
  entrada        date not null,
  salida         date not null,
  nombre         text not null default '' check (char_length(nombre) <= 80),
  telefono       text not null default '' check (char_length(telefono) <= 20),
  email          text not null default '' check (char_length(email) <= 120),
  adultos        integer not null default 0 check (adultos between 0 and 80),
  ninos          integer not null default 0 check (ninos between 0 and 80),
  total          integer not null default 0 check (total >= 0),
  anticipo       integer not null default 0 check (anticipo >= 0),
  pagado         integer not null default 0 check (pagado >= 0),
  desglose       jsonb not null default '{}'::jsonb,
  mensaje        text not null default '' check (char_length(mensaje) <= 500),
  notas          text not null default '' check (char_length(notas) <= 1000),
  comprobante    text,
  vence_en       timestamptz,
  creado_en      timestamptz not null default now(),
  confirmado_en  timestamptz,
  llegada_en     timestamptz,
  salida_en      timestamptz,
  correo_apartado_en     timestamptz,
  correo_confirmacion_en timestamptz,
  aviso_hotel_en         timestamptz,
  check (salida > entrada and salida - entrada <= 400)
);
create index reservas_fechas on public.reservas (entrada, salida);
create unique index reservas_evento_externo on public.reservas (feed_id, canal_uid) where canal_uid is not null;

-- Qué cuartos ocupa cada reserva. La restricción impide los cruces,
-- incluso si dos personas reservan en el mismo segundo.
create table public.reserva_habitaciones (
  reserva_id    uuid not null references public.reservas (id) on delete cascade,
  habitacion_id text not null references public.habitaciones (id),
  periodo       daterange not null,
  ocupa         boolean not null default true,
  primary key (reserva_id, habitacion_id),
  constraint sin_cruces exclude using gist (habitacion_id with =, periodo with &&) where (ocupa)
);

-- Si la reserva se cancela o vence, libera sus cuartos; si cambia de fechas, se mueven.
create function public.sincronizar_ocupacion()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.reserva_habitaciones
     set periodo = daterange(new.entrada, new.salida),
         ocupa = new.estado not in ('cancelada', 'vencida')
   where reserva_id = new.id;
  return new;
end;
$$;
create trigger reservas_ocupacion after update of estado, entrada, salida on public.reservas
  for each row execute function public.sincronizar_ocupacion();

-- Cruces detectados al traer reservas de otros canales.
create table public.conflictos (
  id            uuid primary key default gen_random_uuid(),
  feed_id       uuid references public.canales (id) on delete cascade,
  canal_uid     text not null default '',
  habitacion_id text not null,
  entrada       date not null,
  salida        date not null,
  detalle       text not null default '',
  resuelto      boolean not null default false,
  creado_en     timestamptz not null default now(),
  unique (feed_id, canal_uid, entrada, salida)
);

-- ---------- Entrada y salida ------------------------------------------
create table public.revision_items (
  id     uuid primary key default gen_random_uuid(),
  area   text not null check (char_length(area) between 1 and 40),
  nombre text not null check (char_length(nombre) between 1 and 80),
  orden  integer not null default 0,
  activo boolean not null default true
);

create table public.entregas (
  id               uuid primary key default gen_random_uuid(),
  reserva_id       uuid not null references public.reservas (id) on delete cascade,
  tipo             text not null check (tipo in ('checkin', 'checkout')),
  hecho_por        uuid references auth.users (id) on delete set null,
  hecho_por_correo text not null default '',
  hecho_en         timestamptz not null default now(),
  personas         integer not null default 0 check (personas between 0 and 80),
  lista            jsonb not null default '[]'::jsonb,
  fotos            text[] not null default '{}',
  notas            text not null default '',
  saldo_recibido   integer not null default 0 check (saldo_recibido >= 0),
  unique (reserva_id, tipo)
);

-- ---------- Fotos de la galería ---------------------------------------
create table public.fotos (
  id      uuid primary key default gen_random_uuid(),
  url     text not null check (char_length(url) <= 500),
  titulo  text not null default '' check (char_length(titulo) <= 100),
  album   text not null default 'hotel' check (char_length(album) <= 30),
  orden   integer not null default 0,
  visible boolean not null default true
);

-- ---------- Avisos ----------------------------------------------------
create table public.push_suscripciones (
  endpoint  text primary key check (endpoint ~ '^https://' and char_length(endpoint) <= 600),
  user_id   uuid not null references auth.users (id) on delete cascade,
  p256dh    text not null check (char_length(p256dh) <= 200),
  auth      text not null check (char_length(auth) <= 100),
  creado_en timestamptz not null default now()
);

-- Claves que genera el servidor y que nadie más puede leer.
create table public.secretos (
  id            smallint primary key default 1 check (id = 1),
  cron          text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  vapid_publica text not null default '',
  vapid_privada text not null default ''
);
insert into public.secretos (id) values (1);

create table public.avisos_enviados (
  fecha      date not null,
  canal      text not null,
  destino    text not null,
  enviado_en timestamptz not null default now(),
  primary key (fecha, canal, destino)
);

-- Para frenar a quien intenta adivinar códigos o llenar de reservas falsas.
create table public.intentos (
  id        bigserial primary key,
  quien     text not null,
  accion    text not null,
  creado_en timestamptz not null default now()
);
create index intentos_recientes on public.intentos (quien, accion, creado_en);

-- ---------- Row Level Security ----------------------------------------
alter table public.admins               enable row level security;
alter table public.personal             enable row level security;
alter table public.ajustes              enable row level security;
alter table public.datos_pago           enable row level security;
alter table public.habitaciones         enable row level security;
alter table public.limpieza             enable row level security;
alter table public.temporadas           enable row level security;
alter table public.extras               enable row level security;
alter table public.canales              enable row level security;
alter table public.calendarios          enable row level security;
alter table public.reservas             enable row level security;
alter table public.reserva_habitaciones enable row level security;
alter table public.conflictos           enable row level security;
alter table public.revision_items       enable row level security;
alter table public.entregas             enable row level security;
alter table public.fotos                enable row level security;
alter table public.push_suscripciones   enable row level security;
alter table public.secretos             enable row level security;
alter table public.avisos_enviados      enable row level security;
alter table public.intentos             enable row level security;

create policy admins_ver_propio on public.admins for select to authenticated
  using (user_id = (select auth.uid()));

create policy ajustes_leer on public.ajustes for select to anon, authenticated using (true);
create policy ajustes_editar on public.ajustes for update to authenticated
  using (public.es_admin()) with check (public.es_admin());
create policy pago_admin on public.datos_pago for all to authenticated
  using (public.es_admin()) with check (public.es_admin());

create policy habitaciones_leer on public.habitaciones for select to anon, authenticated
  using (activa or public.es_admin());
create policy habitaciones_admin on public.habitaciones for all to authenticated
  using (public.es_admin()) with check (public.es_admin());
create policy temporadas_leer on public.temporadas for select to anon, authenticated using (true);
create policy temporadas_admin on public.temporadas for all to authenticated
  using (public.es_admin()) with check (public.es_admin());
create policy extras_leer on public.extras for select to anon, authenticated
  using (activo or public.es_admin());
create policy extras_admin on public.extras for all to authenticated
  using (public.es_admin()) with check (public.es_admin());
create policy fotos_leer on public.fotos for select to anon, authenticated
  using (visible or public.es_admin());
create policy fotos_admin on public.fotos for all to authenticated
  using (public.es_admin()) with check (public.es_admin());

create policy canales_admin on public.canales for all to authenticated
  using (public.es_admin()) with check (public.es_admin());
create policy calendarios_admin on public.calendarios for select to authenticated
  using (public.es_admin());
create policy reservas_admin on public.reservas for all to authenticated
  using (public.es_admin()) with check (public.es_admin());
create policy ocupacion_admin on public.reserva_habitaciones for select to authenticated
  using (public.es_admin());
create policy conflictos_admin on public.conflictos for all to authenticated
  using (public.es_admin()) with check (public.es_admin());
create policy limpieza_ver on public.limpieza for select to authenticated
  using (public.es_personal());
create policy revision_leer on public.revision_items for select to authenticated
  using (public.es_personal());
create policy revision_admin on public.revision_items for all to authenticated
  using (public.es_admin()) with check (public.es_admin());
create policy entregas_leer on public.entregas for select to authenticated
  using (public.es_admin());

-- ---------- Permisos --------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on public.ajustes, public.habitaciones, public.temporadas, public.extras, public.fotos
  to anon, authenticated;
grant update on public.ajustes to authenticated;
grant select, insert, update on public.datos_pago to authenticated;
grant insert, update, delete on public.habitaciones, public.temporadas, public.extras, public.fotos
  to authenticated;
grant select on public.admins, public.calendarios, public.reserva_habitaciones, public.limpieza,
  public.entregas to authenticated;
grant select, insert, update, delete on public.canales, public.revision_items to authenticated;
grant select, update on public.conflictos to authenticated;
-- Las reservas se crean con funciones; el panel solo las consulta y cambia.
grant select, update on public.reservas to authenticated;

grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
revoke truncate on public.admins from service_role;

revoke execute on function public.sesion_vigente()       from public, anon, authenticated;
revoke execute on function public.sincronizar_ocupacion() from public, anon, authenticated;
revoke execute on function public.es_dueno()              from public, anon;
grant  execute on function public.es_dueno()              to authenticated;
revoke execute on function public.es_admin()              from public;
revoke execute on function public.es_personal()           from public;
grant  execute on function public.es_admin()              to anon, authenticated;
grant  execute on function public.es_personal()           to anon, authenticated;
