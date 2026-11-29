-- 0002: activa RLS en profiles (en 0001 quedó sin RLS) y endurece el trigger de alta.
-- No se aplica sola: revisar y ejecutar en Supabase solo con confirmación de José.

alter table public.profiles enable row level security;

create policy "profiles: ver el propio" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create policy "profiles: actualizar el propio" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- El trigger corre como SECURITY DEFINER: fijamos search_path vacío
-- y nombres calificados para que no se pueda secuestrar con otro esquema.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
