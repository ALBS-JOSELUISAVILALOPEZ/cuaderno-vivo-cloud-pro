-- 0003: tabla única de sincronización para la app React.
-- Cada fila es un nodo de la jerarquía Tomo > Libro > Cuaderno > Hoja > Cara
-- (o un registro auxiliar: meta, snapshot). El contenido de cada cara va en
-- "content" (documento del editor en JSON). La app guarda primero en el
-- navegador (IndexedDB) y sube aquí los cambios cuando hay conexión.
-- No se aplica sola: ejecutar en Supabase solo con confirmación de José.
-- Se puede ejecutar más de una vez sin error (las políticas se recrean).

create table if not exists public.cv_nodes (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  kind       text        not null check (kind in ('tomo', 'libro', 'cuaderno', 'hoja', 'cara', 'meta', 'snapshot')),
  parent_id  text,
  position   integer     not null default 0,
  title      text        not null default '',
  data       jsonb       not null default '{}'::jsonb,
  content    jsonb,
  deleted    boolean     not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- Descarga incremental: "dame lo que cambió desde X".
create index if not exists cv_nodes_user_updated_idx on public.cv_nodes (user_id, updated_at);
-- Hijos de un nodo, en orden.
create index if not exists cv_nodes_user_parent_idx on public.cv_nodes (user_id, parent_id, position);

alter table public.cv_nodes enable row level security;

drop policy if exists "cv_nodes: leer los propios" on public.cv_nodes;
create policy "cv_nodes: leer los propios" on public.cv_nodes
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "cv_nodes: crear los propios" on public.cv_nodes;
create policy "cv_nodes: crear los propios" on public.cv_nodes
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "cv_nodes: modificar los propios" on public.cv_nodes;
create policy "cv_nodes: modificar los propios" on public.cv_nodes
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "cv_nodes: borrar los propios" on public.cv_nodes;
create policy "cv_nodes: borrar los propios" on public.cv_nodes
  for delete to authenticated
  using ((select auth.uid()) = user_id);
