-- One-time bootstrap only. Run as the project owner in Supabase SQL Editor.
-- Replace the email below with the verified email of the intended administrator.
-- Do not run this from the website or expose database-owner credentials.
begin;

alter table public.profiles disable trigger profiles_protect_role;

do $bootstrap$
declare
  target_user_id uuid;
begin
  select id into target_user_id
  from auth.users
  where lower(email) = lower('replace-with-admin-email@example.com');

  if target_user_id is null then
    raise exception 'No Supabase auth user found for the configured administrator email';
  end if;

  update public.profiles
  set role = 'admin'
  where id = target_user_id;

  if not found then
    raise exception 'No member profile found for the configured administrator';
  end if;
end;
$bootstrap$;

alter table public.profiles enable trigger profiles_protect_role;
commit;
