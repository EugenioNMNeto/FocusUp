begin;
create table public.material_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  material_id uuid not null,
  position_seconds integer not null default 0 check(position_seconds between 0 and 864000),
  completed_at timestamptz,
  primary key(user_id,material_id),
  foreign key(user_id,material_id) references public.materials(user_id,id)
);
create table public.study_sessions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null, topic_id uuid not null, material_id uuid not null,
  kind text not null check(kind in ('theory','questions')),
  planned_seconds integer not null check(planned_seconds between 60 and 86400),
  focused_seconds integer not null default 0 check(focused_seconds between 0 and planned_seconds),
  paused_seconds integer not null default 0 check(paused_seconds>=0),
  break_seconds integer not null check(break_seconds between 0 and 3600),
  status text not null check(status in ('running','paused','completed')),
  started_at timestamptz not null, ended_at timestamptz,
  local_date date not null, last_transition_at timestamptz not null, segment_until timestamptz not null,
  version integer not null default 1,
  overtime_allowed boolean not null default false,
  weights jsonb not null,
  unique(user_id,id),
  foreign key(user_id,subject_id) references public.subjects(user_id,id),
  foreign key(user_id,topic_id) references public.topics(user_id,id),
  foreign key(user_id,material_id) references public.materials(user_id,id)
);
create unique index one_active_study_session on public.study_sessions(user_id) where status in ('running','paused');
create index study_session_day on public.study_sessions(user_id,local_date);
create table public.session_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null, request_id uuid not null,
  kind text not null check(kind in ('start','pause','resume','finish','extend')),
  occurred_at timestamptz not null,
  interval_started_at timestamptz, interval_ended_at timestamptz,
  interval_kind text check(interval_kind in ('focus','pause')),
  payload jsonb not null,
  unique(user_id,request_id),
  foreign key(user_id,session_id) references public.study_sessions(user_id,id)
);
create index session_event_clock on public.session_events(user_id,interval_started_at,interval_ended_at);

alter table public.material_progress enable row level security;
alter table public.study_sessions enable row level security;
alter table public.session_events enable row level security;
revoke all on public.material_progress,public.study_sessions,public.session_events from anon,authenticated;
grant select on public.material_progress,public.study_sessions,public.session_events to authenticated;
create policy own_read on public.material_progress for select to authenticated using((select auth.uid())=user_id);
create policy own_read on public.study_sessions for select to authenticated using((select auth.uid())=user_id);
create policy own_read on public.session_events for select to authenticated using((select auth.uid())=user_id);

-- Only validated RPCs may write authoritative time, progress, topic state or cycle credit.
revoke insert,update on public.subjects from authenticated;
grant insert(id,user_id,name,base_weight,manual_multiplier,active), update(id,user_id,name,base_weight,manual_multiplier,active) on public.subjects to authenticated;
revoke insert,update on public.topics from authenticated;
grant insert(id,user_id,subject_id,title,sort_order,source_ref,estimated_minutes), update(id,user_id,subject_id,title,sort_order,source_ref,estimated_minutes) on public.topics to authenticated;

create function public.keep_completed_session() returns trigger language plpgsql set search_path='' as $$
begin
  if old.status='completed' then raise exception 'Completed sessions are immutable' using errcode='55000'; end if;
  return new;
end;
$$;
revoke all on function public.keep_completed_session() from public,anon,authenticated;
create trigger completed_session_immutable before update on public.study_sessions for each row execute function public.keep_completed_session();

create function public.study_seconds_for_day(p_user uuid,p_day date,p_zone text,p_now timestamptz)
returns integer language sql stable set search_path='' as $$
  with bounds as (select p_day::timestamp at time zone p_zone as lo,(p_day+1)::timestamp at time zone p_zone as hi),
  slices as (
    select interval_started_at as lo, interval_ended_at as hi from public.session_events where user_id=p_user and interval_started_at is not null
    union all
    select last_transition_at,greatest(last_transition_at,least(p_now,segment_until)) from public.study_sessions where user_id=p_user and status in ('running','paused')
  )
  select coalesce(sum(floor(greatest(0,extract(epoch from least(s.hi,b.hi)-greatest(s.lo,b.lo))))),0)::integer from slices s cross join bounds b;
$$;
revoke all on function public.study_seconds_for_day(uuid,date,text,timestamptz) from public,anon,authenticated;

create function public.get_study_runtime() returns jsonb language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_now timestamptz:=clock_timestamp(); v_zone text; v_day date; v_available integer; v_session jsonb;
begin
  if v_user is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select timezone into v_zone from public.profiles where user_id=v_user;
  if not found then raise exception 'Profile unavailable' using errcode='42501'; end if;
  v_day:=(v_now at time zone v_zone)::date;
  select coalesce((select minutes from public.availability_overrides where user_id=v_user and local_date=v_day),
    (select minutes from public.availability where user_id=v_user and weekday=extract(dow from v_day)::integer),0)*60 into v_available;
  select to_jsonb(s)-'weights'-'user_id' into v_session from public.study_sessions s where user_id=v_user and status in ('running','paused');
  return jsonb_build_object('server_now',v_now,'local_date',v_day,'available_seconds',v_available,
    'consumed_seconds',public.study_seconds_for_day(v_user,v_day,v_zone,v_now),'session',v_session,
    'cursor_topic_id',(select topic_id from public.study_cycle_state where user_id=v_user),
    'prerequisites',coalesce((select jsonb_agg(jsonb_build_object('topic_id',topic_id,'prerequisite_id',prerequisite_id)) from public.topic_prerequisites where user_id=v_user),'[]'::jsonb),
    'progress',coalesce((select jsonb_agg(to_jsonb(p)-'user_id') from public.material_progress p where user_id=v_user),'[]'::jsonb),
    'snapshots',coalesce((select jsonb_agg(jsonb_build_object('subject_id',subject_id,'weight',effective_weight)) from public.study_weight_snapshots where user_id=v_user and week_start=date_trunc('week',v_now at time zone v_zone)::date),'[]'::jsonb),
    'history',coalesce((select jsonb_agg(to_jsonb(h)-'weights'-'user_id') from (select * from public.study_sessions where user_id=v_user and status='completed' order by ended_at desc limit 10) h),'[]'::jsonb));
end;
$$;
revoke all on function public.get_study_runtime() from public,anon;
grant execute on function public.get_study_runtime() to authenticated;

create function public.mutate_study_session(
  p_request_id uuid,p_session_id uuid,p_command text,
  p_topic_id uuid default null,p_material_id uuid default null,p_kind text default 'theory',p_planned_seconds integer default null,
  p_expected_version integer default null,p_position_seconds integer default null,p_material_completed boolean default false,
  p_topic_studied boolean default false,p_extra_seconds integer default 0,p_allow_overtime boolean default false
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_user uuid:=auth.uid(); v_now timestamptz; v_profile public.profiles%rowtype; v_session public.study_sessions%rowtype;
  v_event public.session_events%rowtype; v_payload jsonb; v_runtime jsonb; v_day date; v_week date; v_remaining integer;
  v_subject uuid; v_duration integer; v_position integer; v_weights jsonb; v_end timestamptz; v_delta integer; v_left integer;
begin
  if v_user is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_request_id is null or p_session_id is null or p_command is null or p_command not in ('start','pause','resume','finish','extend') then raise exception 'Invalid command' using errcode='23514'; end if;
  select * into v_profile from public.profiles where user_id=v_user for update;
  if not found then raise exception 'Profile unavailable' using errcode='42501'; end if;
  v_now:=clock_timestamp(); v_day:=(v_now at time zone v_profile.timezone)::date;
  v_week:=date_trunc('week',v_now at time zone v_profile.timezone)::date;
  v_payload:=jsonb_build_object('topic',p_topic_id,'material',p_material_id,'kind',p_kind,'planned',p_planned_seconds,'version',p_expected_version,
    'position',p_position_seconds,'material_completed',p_material_completed,'topic_studied',p_topic_studied,'extra',p_extra_seconds,'overtime',p_allow_overtime);
  select * into v_event from public.session_events where user_id=v_user and request_id=p_request_id;
  if found then
    if v_event.session_id<>p_session_id or v_event.kind<>p_command or v_event.payload<>v_payload then raise exception 'Request key reused for different action' using errcode='23514'; end if;
    return public.get_study_runtime();
  end if;
  v_runtime:=public.get_study_runtime();
  v_remaining:=greatest(0,(v_runtime->>'available_seconds')::integer-(v_runtime->>'consumed_seconds')::integer);
  if p_command='start' then
    if exists(select 1 from public.study_sessions where user_id=v_user and status in ('running','paused')) then raise exception 'An active session already exists' using errcode='55000'; end if;
    select t.subject_id,m.duration_seconds,coalesce(mp.position_seconds,0) into v_subject,v_duration,v_position
      from public.topics t join public.subjects s on s.user_id=t.user_id and s.id=t.subject_id
      join public.topic_materials tm on tm.user_id=t.user_id and tm.topic_id=t.id
      join public.materials m on m.user_id=tm.user_id and m.id=tm.material_id
      left join public.material_progress mp on mp.user_id=m.user_id and mp.material_id=m.id
      where t.user_id=v_user and t.id=p_topic_id and m.id=p_material_id and s.active and m.available
        and (p_kind='questions' or (t.state<>'studied' and mp.completed_at is null))
        and not exists(select 1 from public.topic_prerequisites pr join public.topics pt on pt.user_id=pr.user_id and pt.id=pr.prerequisite_id where pr.user_id=v_user and pr.topic_id=t.id and pt.state<>'studied');
    if not found then raise exception 'Topic/material not available to this user' using errcode='42501'; end if;
    if p_kind is null or p_kind not in ('theory','questions') or p_planned_seconds is null or p_planned_seconds<(case when p_kind='questions' then 300 else 60 end)
      or p_planned_seconds>v_profile.focus_min*60 or p_planned_seconds>v_remaining then raise exception 'Invalid duration or daily budget' using errcode='23514'; end if;
    if p_kind='theory' and v_duration is not null and p_planned_seconds>v_duration-v_position then raise exception 'Duration exceeds remaining material' using errcode='23514'; end if;
    insert into public.study_weight_snapshots(user_id,week_start,subject_id,effective_weight)
      select v_user,v_week,s.id,s.base_weight*s.manual_multiplier*(1+case when s.last_studied_at is null then 0.25 else least(greatest(0,extract(epoch from v_now-s.last_studied_at)/86400)/14,0.25) end)
      from public.subjects s where s.user_id=v_user and s.active
      on conflict(user_id,week_start,subject_id) do nothing;
    select coalesce(jsonb_agg(jsonb_build_object('subject_id',w.subject_id,'fraction',w.fraction)),'[]'::jsonb) into v_weights
      from (select sw.subject_id,sw.effective_weight/sum(sw.effective_weight) over() as fraction from public.study_weight_snapshots sw
        join public.subjects s on s.user_id=sw.user_id and s.id=sw.subject_id where sw.user_id=v_user and sw.week_start=v_week and s.active
        and (s.id=v_subject or exists(select 1 from public.topics t join public.topic_materials tm on tm.user_id=t.user_id and tm.topic_id=t.id
          join public.materials m on m.user_id=tm.user_id and m.id=tm.material_id left join public.material_progress mp on mp.user_id=m.user_id and mp.material_id=m.id
          where t.user_id=v_user and t.subject_id=s.id and t.state<>'studied' and m.available and mp.completed_at is null and (m.duration_seconds is null or m.duration_seconds-coalesce(mp.position_seconds,0)>=60)
          and tm.material_id=(select preferred.material_id from public.topic_materials preferred join public.materials pm on pm.user_id=preferred.user_id and pm.id=preferred.material_id where preferred.user_id=v_user and preferred.topic_id=t.id and pm.available order by preferred.is_primary desc,(pm.course_kind in ('base','regular')) desc,preferred.sort_order,preferred.material_id limit 1)
          and not exists(select 1 from public.topic_prerequisites pr join public.topics pt on pt.user_id=pr.user_id and pt.id=pr.prerequisite_id where pr.user_id=v_user and pr.topic_id=t.id and pt.state<>'studied')))) w;
    insert into public.study_sessions(id,user_id,subject_id,topic_id,material_id,kind,planned_seconds,break_seconds,status,started_at,local_date,last_transition_at,segment_until,weights)
      values(p_session_id,v_user,v_subject,p_topic_id,p_material_id,p_kind,p_planned_seconds,v_profile.break_min*60,'running',v_now,v_day,v_now,v_now+p_planned_seconds*interval '1 second',v_weights);
    insert into public.study_cycle_state(user_id,topic_id) values(v_user,p_topic_id) on conflict(user_id) do update set topic_id=excluded.topic_id;
    insert into public.session_events(user_id,session_id,request_id,kind,occurred_at,payload) values(v_user,p_session_id,p_request_id,p_command,v_now,v_payload);
    return public.get_study_runtime();
  end if;
  select * into v_session from public.study_sessions where user_id=v_user and id=p_session_id for update;
  if not found then raise exception 'Session not accessible' using errcode='42501'; end if;
  if v_session.status='completed' then raise exception 'Completed session' using errcode='55000'; end if;
  if p_expected_version is null or p_expected_version<>v_session.version then raise exception 'Session changed; synchronize' using errcode='40001'; end if;
  if (p_command='pause' and v_session.status<>'running') or (p_command='resume' and v_session.status<>'paused') then raise exception 'Invalid transition' using errcode='55000'; end if;
  v_end:=greatest(v_session.last_transition_at,least(v_now,v_session.segment_until));
  v_delta:=floor(extract(epoch from v_end-v_session.last_transition_at))::integer;
  if v_session.status='running' then v_session.focused_seconds:=least(v_session.planned_seconds,v_session.focused_seconds+v_delta);
  else v_session.paused_seconds:=v_session.paused_seconds+v_delta; end if;
  insert into public.session_events(user_id,session_id,request_id,kind,occurred_at,interval_started_at,interval_ended_at,interval_kind,payload)
    values(v_user,p_session_id,p_request_id,p_command,v_now,v_session.last_transition_at,v_end,case when v_session.status='running' then 'focus' else 'pause' end,v_payload);
  update public.study_sessions set focused_seconds=v_session.focused_seconds,paused_seconds=v_session.paused_seconds,last_transition_at=v_now,segment_until=v_now where id=p_session_id and user_id=v_user;
  v_runtime:=public.get_study_runtime();
  v_remaining:=greatest(0,(v_runtime->>'available_seconds')::integer-(v_runtime->>'consumed_seconds')::integer);
  v_left:=v_session.planned_seconds-v_session.focused_seconds;
  if p_command='pause' then
    update public.study_sessions set status='paused',segment_until=v_now+least(v_session.break_seconds,v_remaining)*interval '1 second',version=version+1 where user_id=v_user and id=p_session_id;
  elsif p_command='resume' then
    if v_session.overtime_allowed then v_remaining:=v_left; end if;
    if v_left<1 or v_remaining<1 then raise exception 'No remaining focus or budget' using errcode='23514'; end if;
    update public.study_sessions set status='running',planned_seconds=focused_seconds+least(v_left,v_remaining),segment_until=v_now+least(v_left,v_remaining)*interval '1 second',version=version+1 where user_id=v_user and id=p_session_id;
  elsif p_command='extend' then
    if p_extra_seconds is null or p_extra_seconds not between 60 and 10800 or v_session.planned_seconds+p_extra_seconds>86400
      or (not coalesce(p_allow_overtime,false) and v_left+p_extra_seconds>v_remaining) then raise exception 'Extension exceeds permitted budget' using errcode='23514'; end if;
    update public.study_sessions set status='running',planned_seconds=planned_seconds+p_extra_seconds,segment_until=v_now+(v_left+p_extra_seconds)*interval '1 second',overtime_allowed=overtime_allowed or coalesce(p_allow_overtime,false),version=version+1 where user_id=v_user and id=p_session_id;
  elsif p_command='finish' then
    select duration_seconds into v_duration from public.materials where user_id=v_user and id=v_session.material_id;
    if p_position_seconds is not null and (p_position_seconds<0 or p_position_seconds>864000 or (v_duration is not null and p_position_seconds>v_duration)) then raise exception 'Invalid manual position' using errcode='23514'; end if;
    if p_position_seconds is not null or p_material_completed then
      insert into public.material_progress(user_id,material_id,position_seconds,completed_at)
        values(v_user,v_session.material_id,coalesce(p_position_seconds,0),case when p_material_completed then v_now else null end)
        on conflict(user_id,material_id) do update set position_seconds=coalesce(p_position_seconds,public.material_progress.position_seconds),
          completed_at=case when p_material_completed then v_now else public.material_progress.completed_at end;
    end if;
    update public.topics set state=case when p_topic_studied then 'studied' when state='not_started' and v_session.focused_seconds>0 then 'in_progress' else state end where user_id=v_user and id=v_session.topic_id;
    insert into public.study_cycle_state(user_id,topic_id)
      values(v_user,case when p_topic_studied or exists(select 1 from public.topics where user_id=v_user and id=v_session.topic_id and state='studied') then null else v_session.topic_id end)
      on conflict(user_id) do update set topic_id=excluded.topic_id;
    if v_session.focused_seconds>0 then
      update public.subjects s set cycle_deficit=s.cycle_deficit+(v_session.focused_seconds/60.0)*(w->>'fraction')::numeric
        from jsonb_array_elements(v_session.weights) w where s.user_id=v_user and s.id=(w->>'subject_id')::uuid;
      update public.subjects set cycle_deficit=cycle_deficit-v_session.focused_seconds/60.0,last_studied_at=v_now where user_id=v_user and id=v_session.subject_id;
    end if;
    update public.study_sessions set status='completed',ended_at=v_now,version=version+1 where user_id=v_user and id=p_session_id;
  end if;
  return public.get_study_runtime();
end;
$$;
revoke all on function public.mutate_study_session(uuid,uuid,text,uuid,uuid,text,integer,integer,integer,boolean,boolean,integer,boolean) from public,anon;
grant execute on function public.mutate_study_session(uuid,uuid,text,uuid,uuid,text,integer,integer,integer,boolean,boolean,integer,boolean) to authenticated;
commit;
