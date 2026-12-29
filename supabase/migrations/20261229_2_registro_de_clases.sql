-- =============================================================================
-- 20261229_2_registro_de_clases.sql
--
-- Que paso en cada clase con cada alumna: un titulo (que clase le dio), si
-- asistio, llego tarde, falto o cancelo, y una nota de Brunela. Sirve para las privadas y para las clases en vivo.
-- Pedido de Brunela del 2026-12-19 ("no se cuentan las clases a las que asistio").
--
-- POR QUE UNA TABLA APARTE y no dos columnas en sesiones_privadas: la alumna
-- lee su fila de sesiones_privadas (RLS es por fila, no por columna), y la nota
-- es solo para Brunela.
--
-- ORDEN: DESPUES de 20261009_2_sesiones_privadas.sql. No redefine nada.
-- Se puede correr mas de una vez.
-- ⚠️ Pegar tal cual en el SQL Editor, SIN begin/commit (trampa 7).
-- =============================================================================

create table if not exists public.clases_registro (
  id uuid primary key default gen_random_uuid(),
  alumna_id uuid not null references public.profiles (id) on delete cascade,
  privada_id uuid null unique references public.sesiones_privadas (id) on delete cascade,
  reserva_id uuid null unique references public.live_session_bookings (id) on delete cascade,
  titulo text null
    constraint clases_registro_titulo_corto check (titulo is null or char_length(titulo) <= 120),
  asistencia text null
    constraint clases_registro_asistencia_valida check (asistencia is null or asistencia in ('asistio', 'llego_tarde', 'falto', 'cancelo_tarde', 'aviso_a_tiempo')),
  resumen text null
    constraint clases_registro_resumen_corto check (resumen is null or char_length(resumen) <= 2000),
  updated_by uuid null references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint clases_registro_de_una_clase check (num_nonnulls(privada_id, reserva_id) = 1)
);

comment on table public.clases_registro is
  'Titulo, asistencia y nota de Brunela por clase y alumna. SOLO la ve la admin: la alumna no lee esta tabla.';

create index if not exists clases_registro_alumna_idx on public.clases_registro (alumna_id);

drop trigger if exists trg_clases_registro_updated_at on public.clases_registro;
create trigger trg_clases_registro_updated_at
  before update on public.clases_registro
  for each row execute procedure public.set_current_timestamp_updated_at();

alter table public.clases_registro enable row level security;

drop policy if exists "clases_registro_select_admin" on public.clases_registro;
create policy "clases_registro_select_admin"
  on public.clases_registro
  for select
  to authenticated
  using ((select public.is_admin()));

revoke all on public.clases_registro from anon, authenticated;
grant select on public.clases_registro to authenticated;
grant select, insert, update, delete on public.clases_registro to service_role;

notify pgrst, 'reload schema';

-- VERIFICACION (despues, por separado): con una cuenta de alumna,
--   select * from clases_registro  -> 0 filas; un insert -> 42501.
