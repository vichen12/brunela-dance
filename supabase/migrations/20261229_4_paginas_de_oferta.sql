-- =============================================================================
-- 20261229_4_paginas_de_oferta.sql
--
-- Paginas de venta que arma Brunela (/admin/ofertas): bruneladance.com/<slug>.
-- Eligen un producto (pack, plan, clase, clase en vivo u otra cosa), uno de los
-- diez diseños, colores, fotos y textos.
--
-- `contenido` es jsonb y no una columna por texto: lo valida y completa
-- normalizarContenido() (src/features/ofertas/reglas.ts), que es lo unico que
-- lo lee. El PRECIO NO se guarda aca: sale siempre del producto.
--
-- Nadie la lee desde el navegador: la pagina publica la arma el servidor, que
-- filtra `publicada`. Asi un borrador no se puede espiar.
--
-- ORDEN: despues de la fase A (profiles, is_admin). No redefine nada.
-- Se puede correr mas de una vez.
-- ⚠️ Pegar tal cual en el SQL Editor, SIN begin/commit (trampa 7).
-- =============================================================================

create table if not exists public.paginas_oferta (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    constraint paginas_oferta_slug_valido check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  nombre text not null
    constraint paginas_oferta_nombre_corto check (char_length(nombre) between 1 and 120),
  producto_tipo text not null
    constraint paginas_oferta_tipo_valido check (producto_tipo in ('pack', 'plan', 'vivo', 'clase', 'otro')),
  producto_ref text not null default ''
    constraint paginas_oferta_ref_corta check (char_length(producto_ref) <= 200),
  contenido jsonb not null default '{}'::jsonb
    constraint paginas_oferta_contenido_objeto check (jsonb_typeof(contenido) = 'object'),
  publicada boolean not null default false,
  created_by uuid null references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

comment on table public.paginas_oferta is
  'Paginas de oferta publicas (bruneladance.com/<slug>). Las escribe el panel; las lee solo el servidor.';

drop trigger if exists trg_paginas_oferta_updated_at on public.paginas_oferta;
create trigger trg_paginas_oferta_updated_at
  before update on public.paginas_oferta
  for each row execute procedure public.set_current_timestamp_updated_at();

alter table public.paginas_oferta enable row level security;

drop policy if exists "paginas_oferta_select_admin" on public.paginas_oferta;
create policy "paginas_oferta_select_admin"
  on public.paginas_oferta
  for select
  to authenticated
  using ((select public.is_admin()));

revoke all on public.paginas_oferta from anon, authenticated;
grant select on public.paginas_oferta to authenticated;
grant select, insert, update, delete on public.paginas_oferta to service_role;

notify pgrst, 'reload schema';

-- VERIFICACION (despues, por separado):
--   select count(*) from paginas_oferta;  -> 0
