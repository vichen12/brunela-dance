-- =============================================================================
-- 20261217_recordatorio_onboarding.sql
--
-- Correo para la alumna que creo su cuenta y no completo el onboarding (pedido
-- de Brunela, 2026-12-17). Lo manda el cron a los 2 y a los 9 dias, o Brunela
-- con un boton desde Alumnas.
--
-- Solo agrega 'recordatorio_onboarding' a la lista de tipos de correos_enviados.
--
-- ORDEN: DESPUES de 20261210_sesiones_privadas_recurrentes.sql, que define la
-- lista vigente. Se puede correr mas de una vez.
-- ⚠️ Pegar tal cual en el SQL Editor, SIN begin/commit (trampa 7).
-- =============================================================================

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'correos_enviados_tipo_valido'
       and conrelid = 'public.correos_enviados'::regclass
       and pg_get_constraintdef(oid) like '%''recordatorio_privada''%'
  ) then
    raise exception 'Falta 20261210_sesiones_privadas_recurrentes.sql: correr esa primero.';
  end if;
end;
$$;

alter table public.correos_enviados
  drop constraint if exists correos_enviados_tipo_valido;

alter table public.correos_enviados
  add constraint correos_enviados_tipo_valido check (
    tipo in ('bienvenida', 'gratis_por_vencer', 'gratis_terminado', 'recordatorio_vivo', 'invitacion_vivo', 'clase_nueva', 'volver_al_estudio', 'anuncio', 'aviso_admin', 'recordatorio_privada', 'recordatorio_onboarding')
  );

-- Verificacion: tiene que dar true.
-- select pg_get_constraintdef(oid) like '%recordatorio_onboarding%'
--   from pg_constraint where conname = 'correos_enviados_tipo_valido';
