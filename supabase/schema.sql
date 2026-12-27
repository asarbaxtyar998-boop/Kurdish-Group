-- Run this file once in the Supabase SQL Editor for your project.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique,
  display_name text not null default 'ئەندام',
  bio text not null default '',
  avatar_url text,
  role text not null default 'member' check (role in ('member', 'admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null default '',
  image_url text,
  created_at timestamptz not null default now(),
  constraint posts_have_content check (length(trim(body)) > 0 or image_url is not null)
);

create table if not exists public.likes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in ('like', 'comment')),
  post_id uuid references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists posts_created_at_idx on public.posts (created_at desc);
create index if not exists comments_post_created_idx on public.comments (post_id, created_at);
create index if not exists messages_created_at_idx on public.messages (created_at desc);
create index if not exists notifications_user_created_idx on public.notifications (user_id, created_at desc);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role and not public.is_admin() then
    raise exception 'Only an administrator can change a member role';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_role on public.profiles;
create trigger profiles_protect_role
before update on public.profiles
for each row execute function public.protect_profile_role();

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_username text;
begin
  base_username := lower(regexp_replace(
    coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1), 'member'),
    '[^a-zA-Z0-9_]', '', 'g'
  ));
  if base_username = '' then base_username := 'member'; end if;
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    left(base_username, 24) || '_' || left(replace(new.id::text, '-', ''), 6),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), 'ئەندام')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.create_profile_for_new_user();

create or replace function public.notify_post_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  post_owner uuid;
begin
  select user_id into post_owner from public.posts where id = new.post_id;
  if post_owner is not null and post_owner <> new.user_id then
    insert into public.notifications (user_id, actor_id, kind, post_id)
    values (
      post_owner,
      new.user_id,
      case when tg_table_name = 'likes' then 'like' else 'comment' end,
      new.post_id
    );
  end if;
  return new;
end;
$$;

drop trigger if exists notify_post_like on public.likes;
create trigger notify_post_like after insert on public.likes
for each row execute function public.notify_post_activity();
drop trigger if exists notify_post_comment on public.comments;
create trigger notify_post_comment after insert on public.comments
for each row execute function public.notify_post_activity();

alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.likes enable row level security;
alter table public.comments enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;

drop policy if exists "Profiles are visible to everyone" on public.profiles;
create policy "Profiles are visible to everyone" on public.profiles for select using (true);
drop policy if exists "Members update their own profile" on public.profiles;
create policy "Members update their own profile" on public.profiles for update to authenticated
using ((select auth.uid()) = id or public.is_admin())
with check ((select auth.uid()) = id or public.is_admin());

drop policy if exists "Posts are visible to everyone" on public.posts;
create policy "Posts are visible to everyone" on public.posts for select using (true);
drop policy if exists "Members create their own posts" on public.posts;
create policy "Members create their own posts" on public.posts for insert to authenticated
with check ((select auth.uid()) = user_id);
drop policy if exists "Authors and admins delete posts" on public.posts;
create policy "Authors and admins delete posts" on public.posts for delete to authenticated
using ((select auth.uid()) = user_id or public.is_admin());

drop policy if exists "Likes are visible to everyone" on public.likes;
create policy "Likes are visible to everyone" on public.likes for select using (true);
drop policy if exists "Members like as themselves" on public.likes;
create policy "Members like as themselves" on public.likes for insert to authenticated
with check ((select auth.uid()) = user_id);
drop policy if exists "Members remove their own likes" on public.likes;
create policy "Members remove their own likes" on public.likes for delete to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Comments are visible to everyone" on public.comments;
create policy "Comments are visible to everyone" on public.comments for select using (true);
drop policy if exists "Members write their own comments" on public.comments;
create policy "Members write their own comments" on public.comments for insert to authenticated
with check ((select auth.uid()) = user_id);
drop policy if exists "Authors and admins delete comments" on public.comments;
create policy "Authors and admins delete comments" on public.comments for delete to authenticated
using ((select auth.uid()) = user_id or public.is_admin());

drop policy if exists "Signed-in members can read chat" on public.messages;
create policy "Signed-in members can read chat" on public.messages for select to authenticated using (true);
drop policy if exists "Members write chat as themselves" on public.messages;
create policy "Members write chat as themselves" on public.messages for insert to authenticated
with check ((select auth.uid()) = user_id);
drop policy if exists "Authors and admins delete messages" on public.messages;
create policy "Authors and admins delete messages" on public.messages for delete to authenticated
using ((select auth.uid()) = user_id or public.is_admin());

drop policy if exists "Members read their own notifications" on public.notifications;
create policy "Members read their own notifications" on public.notifications for select to authenticated
using ((select auth.uid()) = user_id);
drop policy if exists "Members update their own notifications" on public.notifications;
create policy "Members update their own notifications" on public.notifications for update to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Admins manage notifications" on public.notifications;
create policy "Admins manage notifications" on public.notifications for all to authenticated
using (public.is_admin()) with check (public.is_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('community-images', 'community-images', true, 5242880, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'];

drop policy if exists "Community images are publicly readable" on storage.objects;
create policy "Community images are publicly readable" on storage.objects for select
using (bucket_id = 'community-images');
drop policy if exists "Members upload their own community images" on storage.objects;
create policy "Members upload their own community images" on storage.objects for insert to authenticated
with check (bucket_id = 'community-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Members delete their own community images" on storage.objects;
create policy "Members delete their own community images" on storage.objects for delete to authenticated
using (bucket_id = 'community-images' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin()));

grant select on public.profiles, public.posts, public.likes, public.comments to anon, authenticated;
grant update (username, display_name, bio, avatar_url, role) on public.profiles to authenticated;
grant insert, delete on public.posts to authenticated;
grant insert, delete on public.likes to authenticated;
grant insert, delete on public.comments to authenticated;
grant select, insert, delete on public.messages to authenticated;
grant select, update on public.notifications to authenticated;

do $$
declare
  table_name text;
begin
  foreach table_name in array array['posts','likes','comments','messages','notifications'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = table_name
    ) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end;
$$;
