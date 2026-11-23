-- =============================================================================
-- 20261123_bucket_subtitulos.sql
--
-- El bucket de subtitulos de las clases (.vtt), que usan
-- app/api/admin/videos/idiomas y src/lib/audio/idiomas.ts.
--
-- POR QUE: en Brunela se creo A MANO en el panel de Supabase el 2026-11-12, y
-- ninguna migracion lo creaba (trampa 5: lo que vive solo en el panel se pierde
-- al reconstruir). En la plataforma cada estudio nuevo nace de las migraciones,
-- asi que sin esto subir subtitulos fallaba en todos.
--
-- Mismos valores que el de Brunela: privado, 2 MB, solo text/vtt. Sin policies:
-- lo escribe y lo firma el servidor con service_role; ni las alumnas ni la
-- admin lo leen directo.
--
-- Idempotente: en Brunela, donde ya existe, no cambia nada.
-- ⚠️ Pegar tal cual en el SQL Editor, SIN begin/commit (trampa 7).
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('class-subtitles', 'class-subtitles', false, 2097152, array['text/vtt'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Verificacion: tiene que devolver una fila, privada, 2097152, {text/vtt}.
-- select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'class-subtitles';
