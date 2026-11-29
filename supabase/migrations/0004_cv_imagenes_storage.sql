-- 0004: las imágenes del cuaderno se guardan aparte, en Supabase Storage.
-- Bucket privado "cv-imagenes". Cada usuario solo ve y sube archivos dentro de
-- su carpeta: cv-imagenes/{su id}/{huella}.{ext}. En la tabla cv_nodes queda solo
-- la referencia (cvimg:{huella}.{ext}), así la base guarda texto y pesa poco.
-- Se puede ejecutar más de una vez sin error.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cv-imagenes', 'cv-imagenes', false, 10485760,
        array['image/webp', 'image/jpeg', 'image/png', 'image/gif', 'image/svg+xml'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "cv-imagenes: leer las propias" on storage.objects;
create policy "cv-imagenes: leer las propias" on storage.objects
  for select to authenticated
  using (bucket_id = 'cv-imagenes' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "cv-imagenes: subir las propias" on storage.objects;
create policy "cv-imagenes: subir las propias" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'cv-imagenes' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "cv-imagenes: borrar las propias" on storage.objects;
create policy "cv-imagenes: borrar las propias" on storage.objects
  for delete to authenticated
  using (bucket_id = 'cv-imagenes' and (storage.foldername(name))[1] = (select auth.uid())::text);
