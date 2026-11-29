begin;

create table public.availability (
  user_id uuid not null references auth.users(id) on delete cascade,
  weekday integer not null check (weekday between 0 and 6),
  minutes integer not null check (minutes between 0 and 1440),
  primary key (user_id, weekday)
);
create table public.availability_overrides (
  user_id uuid not null references auth.users(id) on delete cascade,
  local_date date not null,
  minutes integer not null check (minutes between 0 and 1440),
  primary key (user_id, local_date)
);
create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 160),
  base_weight numeric not null default 1 check (base_weight > 0 and base_weight <= 1000),
  manual_multiplier numeric not null default 1 check (manual_multiplier between 0.5 and 2),
  active boolean not null default true,
  cycle_deficit numeric not null default 0,
  last_studied_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, id)
);
create unique index subjects_name_per_user on public.subjects(user_id, lower(btrim(name)));
create table public.topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 240),
  sort_order integer not null default 0 check (sort_order between 0 and 100000),
  state text not null default 'not_started' check (state in ('not_started', 'in_progress', 'studied', 'needs_reinforcement')),
  source_ref text,
  estimated_minutes integer check (estimated_minutes >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, subject_id) references public.subjects(user_id, id)
);
create index topics_subject_order on public.topics(user_id, subject_id, sort_order, id);
create table public.materials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  drive_file_id text,
  title text not null check (char_length(btrim(title)) between 1 and 240),
  url text not null check (char_length(url) <= 2048 and url ~* '^https?://[^[:space:]]+$' and url !~* '^https?://[^/]*@'),
  mime_type text,
  folder_path text,
  course_kind text not null default 'outro' check (course_kind in ('base','regular','trilha','revisao','simulado','mentoria','outro')),
  teacher text not null default '' check (char_length(teacher) <= 160),
  duration_seconds integer check (duration_seconds between 0 and 864000),
  modified_at timestamptz not null default now(),
  available boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, id)
);
create unique index materials_drive_id on public.materials(user_id, drive_file_id) where drive_file_id is not null;
create table public.topic_materials (
  user_id uuid not null references auth.users(id) on delete cascade,
  topic_id uuid not null,
  material_id uuid not null,
  is_primary boolean not null default false,
  sort_order integer not null default 0 check (sort_order between 0 and 100000),
  primary key (user_id, topic_id, material_id),
  foreign key (user_id, topic_id) references public.topics(user_id, id),
  foreign key (user_id, material_id) references public.materials(user_id, id)
);
create unique index topic_one_primary on public.topic_materials(user_id, topic_id) where is_primary;

do $$ declare table_name text; begin
  foreach table_name in array array['availability','availability_overrides','subjects','topics','materials','topic_materials'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from anon', table_name);
    execute format('grant select, insert, update, delete on public.%I to authenticated', table_name);
    execute format('create policy own_select on public.%I for select to authenticated using ((select auth.uid()) = user_id)', table_name);
    execute format('create policy own_insert on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', table_name);
    execute format('create policy own_update on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', table_name);
    execute format('create policy own_delete on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', table_name);
  end loop;
end $$;

create function public.save_study_preferences(
  p_display_name text, p_timezone text, p_focus_min integer, p_break_min integer,
  p_weekly integer[], p_today_mode text, p_today_minutes integer, p_today_date date
) returns void language plpgsql security invoker set search_path = '' as $$
declare v_user uuid := auth.uid(); v_today date; i integer;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_weekly is null or array_ndims(p_weekly) <> 1 or cardinality(p_weekly) <> 7 or array_lower(p_weekly, 1) <> 1
    or exists (select 1 from unnest(p_weekly) n where n is null or n < 0 or n > 1440)
    or p_today_mode is null or p_today_mode not in ('weekly', 'custom') then
    raise exception 'Invalid availability' using errcode = '23514';
  end if;
  perform 1 from public.profiles where user_id = v_user for update;
  if not found then raise exception 'Profile missing' using errcode = 'P0002'; end if;
  update public.profiles set display_name = btrim(p_display_name), timezone = p_timezone,
    focus_min = p_focus_min, break_min = p_break_min where user_id = v_user;
  v_today := (now() at time zone p_timezone)::date;
  if p_today_mode = 'custom' and (p_today_date is null or p_today_date <> v_today) then
    raise exception 'Local day changed; reload the form' using errcode = '22007';
  end if;
  for i in 0..6 loop
    insert into public.availability(user_id, weekday, minutes) values(v_user, i, p_weekly[i+1])
    on conflict(user_id, weekday) do update set minutes = excluded.minutes;
  end loop;
  if p_today_mode = 'custom' then
    insert into public.availability_overrides(user_id, local_date, minutes) values(v_user, v_today, p_today_minutes)
    on conflict(user_id, local_date) do update set minutes = excluded.minutes;
  else
    delete from public.availability_overrides where user_id = v_user and local_date = v_today;
  end if;
end;
$$;

create function public.save_manual_material(
  p_id uuid, p_topic_id uuid, p_title text, p_url text, p_duration_minutes integer,
  p_sort_order integer, p_is_primary boolean, p_available boolean, p_course_kind text, p_teacher text
) returns void language plpgsql security invoker set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  -- Serialize primary-source changes for this topic, including concurrent requests.
  perform 1 from public.topics where user_id = v_user and id = p_topic_id for update;
  if not found then raise exception 'Topic not accessible' using errcode = '42501'; end if;
  insert into public.materials(id, user_id, title, url, duration_seconds, available, course_kind, teacher)
    values(p_id, v_user, btrim(p_title), p_url, p_duration_minutes * 60, p_available, p_course_kind, btrim(p_teacher))
    on conflict(id) do update set title = excluded.title, url = excluded.url, duration_seconds = excluded.duration_seconds,
      available = excluded.available, course_kind = excluded.course_kind, teacher = excluded.teacher, modified_at = now();
  if not p_available then
    update public.topic_materials set is_primary = false where user_id = v_user and material_id = p_id;
  end if;
  if p_is_primary and p_available then
    update public.topic_materials set is_primary = false where user_id = v_user and topic_id = p_topic_id and is_primary;
  end if;
  insert into public.topic_materials(user_id, topic_id, material_id, is_primary, sort_order)
    values(v_user, p_topic_id, p_id, p_is_primary and p_available, p_sort_order)
    on conflict(user_id, topic_id, material_id) do update set is_primary = excluded.is_primary, sort_order = excluded.sort_order;
end;
$$;

create function public.save_manual_material_batch(p_topic_id uuid, p_items jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare item jsonb;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'Invalid batch' using errcode = '23514'; end if;
  if jsonb_array_length(p_items) not between 1 and 20
    or (select count(*) from jsonb_array_elements(p_items) i where (i->>'is_primary')::boolean) > 1
    or (select count(distinct i->>'id') from jsonb_array_elements(p_items) i) <> jsonb_array_length(p_items) then
    raise exception 'Invalid batch' using errcode = '23514';
  end if;
  for item in select * from jsonb_array_elements(p_items) loop
    perform public.save_manual_material((item->>'id')::uuid, p_topic_id, item->>'title', item->>'url',
      (item->>'duration_minutes')::integer, (item->>'sort_order')::integer, (item->>'is_primary')::boolean,
      (item->>'available')::boolean, item->>'course_kind', item->>'teacher');
  end loop;
end;
$$;

revoke all on function public.save_study_preferences(text,text,integer,integer,integer[],text,integer,date) from public, anon;
revoke all on function public.save_manual_material(uuid,uuid,text,text,integer,integer,boolean,boolean,text,text) from public, anon;
revoke all on function public.save_manual_material_batch(uuid,jsonb) from public, anon;
grant execute on function public.save_study_preferences(text,text,integer,integer,integer[],text,integer,date) to authenticated;
grant execute on function public.save_manual_material(uuid,uuid,text,text,integer,integer,boolean,boolean,text,text) to authenticated;
grant execute on function public.save_manual_material_batch(uuid,jsonb) to authenticated;

commit;
