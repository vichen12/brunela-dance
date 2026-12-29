-- =============================================================================
-- 20261229_privadas_sin_repetir.sql
--
-- Limpia las sesiones privadas duplicadas (misma alumna, misma hora) y hace que
-- la base no acepte otras.
--
-- NO BORRA NADA: la repetida queda 'cancelada' y la repeticion semanal de mas
-- queda inactiva. No le escribe a la alumna. Se queda la que tiene enlace; si
-- las dos lo tienen (o ninguna), la mas vieja.
--
-- ORDEN: DESPUES de 20261210_sesiones_privadas_recurrentes.sql.
-- Se puede correr mas de una vez.
-- ⚠️ Pegar tal cual en el SQL Editor, SIN begin/commit (trampa 7).
--
-- PARA VER ANTES QUE HAY REPETIDO (no cambia nada):
--   select p.full_name, s.starts_at at time zone 'Europe/Madrid' as hora_madrid,
--          count(*) as veces, count(distinct s.serie_id) as series
--     from public.sesiones_privadas s join public.profiles p on p.id = s.alumna_id
--    where s.estado = 'agendada'
--    group by 1, 2 having count(*) > 1 order by 2;
-- =============================================================================

-- 1. Repeticiones semanales iguales: queda una activa.
update public.sesiones_privadas_series s
   set activa = false
  from (
    select id, row_number() over (
             partition by alumna_id, dia_semana, hora
             order by (enlace is not null) desc, created_at, id) as n
      from public.sesiones_privadas_series
     where activa
  ) r
 where r.id = s.id and r.n > 1;

-- 2. Sesiones iguales: queda una agendada.
update public.sesiones_privadas s
   set estado = 'cancelada'
  from (
    select x.id, row_number() over (
             partition by x.alumna_id, x.starts_at
             order by (x.enlace is not null) desc, coalesce(se.activa, false) desc, x.created_at, x.id) as n
      from public.sesiones_privadas x
      left join public.sesiones_privadas_series se on se.id = x.serie_id
     where x.estado = 'agendada'
  ) r
 where r.id = s.id and r.n > 1;

-- 3. Que no vuelva a pasar, ni con dos envios a la vez.
create unique index if not exists sesiones_privadas_series_sin_repetir
  on public.sesiones_privadas_series (alumna_id, dia_semana, hora) where activa;

create unique index if not exists sesiones_privadas_sin_repetir
  on public.sesiones_privadas (alumna_id, starts_at) where estado = 'agendada';

-- VERIFICACION (despues, por separado): la consulta de arriba da 0 filas, y
--   select indexname from pg_indexes where indexname like 'sesiones_privadas%sin_repetir'; -- 2 filas
