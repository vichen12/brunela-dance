-- =============================================================================
-- 20261210_sesiones_privadas_recurrentes.sql
--
-- Sesiones privadas que se repiten todas las semanas ("todos los viernes a las
-- 13:00"), pedido de Brunela del 2026-12-08.
--
-- COMO FUNCIONA
--   - sesiones_privadas_series guarda la regla: alumna, dia de la semana y hora
--     DE MADRID (texto, no timestamptz: "13:00" es las 13:00 antes y despues
--     del cambio de hora).
--   - La aplicacion crea las sesiones de las proximas 4 semanas en la tabla de
--     siempre, y el cron diario va sumando. Cada una se edita o se cancela por
--     separado, como cualquier otra.
--   - unique (serie_id, serie_fecha): serie_fecha es el dia que le TOCABA, y no
--     cambia al editar. Por eso una sesion movida o cancelada no se vuelve a crear.
--
-- Tambien agrega 'recordatorio_privada' a los tipos de correos_enviados (el
-- mail de la mañana de la sesion).
--
-- ORDEN: DESPUES de 20261009_2_sesiones_privadas.sql y de
-- 20261112_aviso_admin_registrado.sql (parte de la lista de tipos de esa).
--
-- Se puede correr mas de una vez.
-- ⚠️ Pegar tal cual en el SQL Editor, SIN begin/commit (trampa 7).
-- =============================================================================

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'correos_enviados_tipo_valido'
       and conrelid = 'public.correos_enviados'::regclass
       and pg_get_constraintdef(oid) like '%''aviso_admin''%'
  ) then
    raise exception 'Falta 20261112_aviso_admin_registrado.sql: correr esa primero.';
  end if;
end;
$$;

create table if not exists public.sesiones_privadas_series (
  id uuid primary key default gen_random_uuid(),
  alumna_id uuid not null references public.profiles (id) on delete cascade,
  -- 1 = lunes ... 7 = domingo.
  dia_semana smallint not null
    constraint sesiones_privadas_series_dia_valido check (dia_semana between 1 and 7),
  hora text not null
    constraint sesiones_privadas_series_hora_valida check (hora ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  desde date not null,
  duracion_minutos integer not null default 60
    constraint sesiones_privadas_series_duracion_valida check (duracion_minutos between 15 and 240),
  enlace text null
    constraint sesiones_privadas_series_enlace_https check (enlace is null or enlace like 'https://%'),
  proveedor text null
    constraint sesiones_privadas_series_proveedor_valido check (proveedor is null or proveedor in ('zoom', 'meet', 'otro')),
  nota text null
    constraint sesiones_privadas_series_nota_corta check (nota is null or char_length(nota) <= 1000),
  activa boolean not null default true,
  created_by uuid null references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now())
);

comment on table public.sesiones_privadas_series is
  'Sesiones privadas semanales. La hora es de Madrid. La app y el cron crean las sesiones de las proximas 4 semanas.';

alter table public.sesiones_privadas
  add column if not exists serie_id uuid null references public.sesiones_privadas_series (id) on delete set null,
  add column if not exists serie_fecha date null;

create unique index if not exists sesiones_privadas_serie_fecha_unica
  on public.sesiones_privadas (serie_id, serie_fecha);

-- Igual que sesiones_privadas: la alumna lee lo suyo y la admin todo; escribe
-- solo la app, con service_role.
alter table public.sesiones_privadas_series enable row level security;

drop policy if exists "sesiones_privadas_series_select_propias_o_admin" on public.sesiones_privadas_series;
create policy "sesiones_privadas_series_select_propias_o_admin"
  on public.sesiones_privadas_series
  for select
  to authenticated
  using (
    (select auth.uid()) = alumna_id
    or (select public.is_admin())
  );

revoke all on public.sesiones_privadas_series from anon, authenticated;
grant select on public.sesiones_privadas_series to authenticated;
grant select, insert, update, delete on public.sesiones_privadas_series to service_role;

alter table public.correos_enviados
  drop constraint if exists correos_enviados_tipo_valido;

alter table public.correos_enviados
  add constraint correos_enviados_tipo_valido check (
    tipo in ('bienvenida', 'gratis_por_vencer', 'gratis_terminado', 'recordatorio_vivo', 'invitacion_vivo', 'clase_nueva', 'volver_al_estudio', 'anuncio', 'aviso_admin', 'recordatorio_privada')
  );

notify pgrst, 'reload schema';

-- VERIFICACION (despues, por separado):
--   select relname, relrowsecurity from pg_class
--    where oid = 'public.sesiones_privadas_series'::regclass;        -- true
--   select column_name from information_schema.columns
--    where table_name = 'sesiones_privadas' and column_name like 'serie_%'; -- 2 filas
