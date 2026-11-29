begin;

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  timezone text not null default 'America/Sao_Paulo',
  focus_min integer not null default 25 check (focus_min between 5 and 180),
  break_min integer not null default 5 check (break_min between 0 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on public.profiles from anon;
grant select, insert, update, delete on public.profiles to authenticated;

create policy profiles_select on public.profiles for select to authenticated
  using ((select auth.uid()) = user_id);
create policy profiles_insert on public.profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy profiles_update on public.profiles for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy profiles_delete on public.profiles for delete to authenticated
  using ((select auth.uid()) = user_id);

create function public.validate_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Invalid timezone' using errcode = '23514';
  end if;
  if TG_OP = 'UPDATE' and new.user_id <> old.user_id then
    raise exception 'Profile ownership cannot change' using errcode = '23514';
  end if;
  new.updated_at = now();
  return new;
end;
$$;

create trigger validate_profile before insert or update on public.profiles
  for each row execute function public.validate_profile();

-- Elevated only to provision the owning user's profile. No metadata is trusted.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id) values (new.id);
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.validate_profile() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Include accounts provisioned before this migration, without inventing data.
insert into public.profiles (user_id) select id from auth.users on conflict (user_id) do nothing;

commit;
