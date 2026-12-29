-- =============================================================================
-- 20261229_3_recordatorios_por_mail.sql
--
-- El reloj de los recordatorios de clase por mail: un dia antes y una hora
-- antes, con el enlace, para las clases en vivo y las sesiones privadas.
--
-- COMO FUNCIONA: cada 10 minutos Supabase (pg_cron) le avisa al sitio con una
-- clave que se genera ACA y no sale de la base. El sitio mira que clases vienen
-- y manda los mails por Resend, como todos los demas. No hay que cargar ninguna
-- clave a mano ni tocar Vercel.
--
-- ORDEN: DESPUES de 20261009_3_correos_enviados.sql. No redefine nada.
-- Se puede correr mas de una vez: la clave se conserva y el reloj no se duplica.
-- ⚠️ Pegar tal cual en el SQL Editor, SIN begin/commit (trampa 7).
-- =============================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

create table if not exists public.reloj_recordatorios (
  id boolean primary key default true check (id),
  clave text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  ultima_corrida timestamptz null
);

comment on table public.reloj_recordatorios is
  'Una fila: la clave con la que pg_cron llama al sitio y cuando corrio por ultima vez. Solo service_role.';

insert into public.reloj_recordatorios (id) values (true) on conflict (id) do nothing;

-- Sin policies a proposito: ni la admin lee la clave desde el navegador.
alter table public.reloj_recordatorios enable row level security;
revoke all on public.reloj_recordatorios from anon, authenticated;
grant select, update on public.reloj_recordatorios to service_role;

create or replace function public.avisar_recordatorios()
returns void
language sql
security definer
set search_path = ''
as $$
  select net.http_post(
    url := 'https://bruneladance.com/api/cron/recordatorios',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || r.clave),
    timeout_milliseconds := 55000
  )
  from public.reloj_recordatorios r;
$$;

revoke all on function public.avisar_recordatorios() from public, anon, authenticated;

-- Con el mismo nombre, cron.schedule reemplaza la tarea en vez de sumar otra.
select cron.schedule('recordatorios-de-clase', '*/10 * * * *', 'select public.avisar_recordatorios()');

notify pgrst, 'reload schema';

-- VERIFICACION (despues, por separado, pasados 10 minutos y con el sitio publicado):
--   select ultima_corrida from public.reloj_recordatorios;             -- hace menos de 10 min
--   select status_code, created from net._http_response order by created desc limit 3;  -- 200
-- PARA APAGARLO: select cron.unschedule('recordatorios-de-clase');
