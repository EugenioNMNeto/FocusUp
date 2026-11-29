begin;
create table public.study_weight_snapshots (
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  subject_id uuid not null,
  effective_weight numeric not null check (effective_weight > 0),
  primary key(user_id, week_start, subject_id),
  foreign key(user_id, subject_id) references public.subjects(user_id, id)
);
create table public.study_cycle_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  topic_id uuid,
  foreign key(user_id, topic_id) references public.topics(user_id, id)
);
create table public.topic_prerequisites (
  user_id uuid not null references auth.users(id) on delete cascade,
  topic_id uuid not null,
  prerequisite_id uuid not null,
  primary key(user_id, topic_id, prerequisite_id),
  check(topic_id <> prerequisite_id),
  foreign key(user_id, topic_id) references public.topics(user_id,id),
  foreign key(user_id, prerequisite_id) references public.topics(user_id,id)
);

alter table public.study_weight_snapshots enable row level security;
alter table public.study_cycle_state enable row level security;
alter table public.topic_prerequisites enable row level security;
revoke all on public.study_weight_snapshots, public.study_cycle_state, public.topic_prerequisites from anon, authenticated;
grant select on public.study_weight_snapshots, public.study_cycle_state, public.topic_prerequisites to authenticated;
create policy own_read on public.study_weight_snapshots for select to authenticated using((select auth.uid())=user_id);
create policy own_read on public.study_cycle_state for select to authenticated using((select auth.uid())=user_id);
create policy own_read on public.topic_prerequisites for select to authenticated using((select auth.uid())=user_id);

create function public.invalidate_study_weight() returns trigger
language plpgsql security definer set search_path='' as $$
declare zone text; week date;
begin
  if new.base_weight is distinct from old.base_weight or new.manual_multiplier is distinct from old.manual_multiplier or new.active is distinct from old.active then
    select timezone into zone from public.profiles where user_id=new.user_id;
    week := date_trunc('week',now() at time zone zone)::date;
    delete from public.study_weight_snapshots where user_id=new.user_id and week_start=week;
  end if;
  return new;
end;
$$;
revoke all on function public.invalidate_study_weight() from public, anon, authenticated;
create trigger study_weight_edited after update on public.subjects for each row execute function public.invalidate_study_weight();
commit;
