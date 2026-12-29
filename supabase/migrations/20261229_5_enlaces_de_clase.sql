-- =============================================================================
-- 20261229_5_enlaces_de_clase.sql
--
-- Enlaces que acompañan a una clase grabada: la playlist de Spotify, un video de
-- YouTube, lo que Brunela quiera sumar. Los ve quien puede ver la clase: van en
-- la misma fila, asi que los cubre la misma regla (RLS de videos).
--
-- Forma: [{ "titulo": "Musica de la clase", "url": "https://..." }], hasta 10.
-- La valida src/features/studio/enlaces-de-clase.ts.
--
-- ORDEN: despues de phase_a. Agrega una columna, no redefine nada.
-- Se puede correr mas de una vez.
-- ⚠️ Pegar tal cual en el SQL Editor, SIN begin/commit (trampa 7).
-- =============================================================================

alter table public.videos
  add column if not exists enlaces jsonb not null default '[]'::jsonb;

alter table public.videos drop constraint if exists videos_enlaces_es_lista;
alter table public.videos add constraint videos_enlaces_es_lista
  check (jsonb_typeof(enlaces) = 'array' and jsonb_array_length(enlaces) <= 10);

comment on column public.videos.enlaces is
  'Enlaces de apoyo de la clase (Spotify, YouTube...): [{titulo, url}]. Solo https.';

notify pgrst, 'reload schema';

-- VERIFICACION (despues, por separado):
--   select slug, enlaces from videos limit 3;  -> []
