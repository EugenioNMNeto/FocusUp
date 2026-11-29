begin;
alter table public.profiles add column loop_minutes integer not null default 60 check(loop_minutes between 5 and 180);
grant update(loop_minutes) on public.profiles to authenticated;
create table public.study_circuits (
 user_id uuid primary key references auth.users(id) on delete cascade,
 version integer not null default 1 check(version>0), round integer not null default 1 check(round>0),
 position integer not null default 0 check(position>=0), focused_seconds integer not null default 0 check(focused_seconds>=0),
 slots jsonb not null check(jsonb_typeof(slots)='array' and jsonb_array_length(slots) between 1 and 100),
 updated_at timestamptz not null default clock_timestamp()
);
create table public.circuit_sessions (
 user_id uuid not null references auth.users(id) on delete cascade, session_id uuid not null,
 version integer not null, round integer not null, position integer not null, credited boolean not null default false,
 primary key(user_id,session_id), foreign key(user_id,session_id) references public.study_sessions(user_id,id)
);
alter table public.study_circuits enable row level security;
alter table public.circuit_sessions enable row level security;
revoke all on public.study_circuits,public.circuit_sessions from public,anon,authenticated;
grant select on public.study_circuits,public.circuit_sessions to authenticated;
create policy own_read on public.study_circuits for select to authenticated using((select auth.uid())=user_id);
create policy own_read on public.circuit_sessions for select to authenticated using((select auth.uid())=user_id);

-- Keep the proven timer implementation behind its existing signature and wrap atomic credit.
alter function public.mutate_study_session(uuid,uuid,text,uuid,uuid,text,integer,integer,integer,boolean,boolean,integer,boolean) rename to mutate_study_session_core;
revoke all on function public.mutate_study_session_core(uuid,uuid,text,uuid,uuid,text,integer,integer,integer,boolean,boolean,integer,boolean) from public,anon,authenticated;
create or replace function public.mutate_study_session_core(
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
        and (p_kind='questions' or (t.state<>'studied' and (mp.completed_at is null or (t.drive_auto_root is not null and t.drive_auto_active))))
        and not exists(select 1 from public.topic_prerequisites pr join public.topics pt on pt.user_id=pr.user_id and pt.id=pr.prerequisite_id where pr.user_id=v_user and pr.topic_id=t.id and pt.state<>'studied');
    if not found then raise exception 'Topic/material not available to this user' using errcode='42501'; end if;
    if p_kind is null or p_kind not in ('theory','questions') or p_planned_seconds is null or p_planned_seconds<(case when p_kind='questions' then 300 else 60 end)
      or p_planned_seconds>v_profile.focus_min*60 or p_planned_seconds>v_remaining then raise exception 'Invalid duration or daily budget' using errcode='23514'; end if;
    if p_kind='theory' and v_duration is not null and p_planned_seconds>v_duration-v_position and not exists(select 1 from public.topics where user_id=v_user and id=p_topic_id and drive_auto_root is not null and drive_auto_active) then raise exception 'Duration exceeds remaining material' using errcode='23514'; end if;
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

create function public.mutate_study_session(
 p_request_id uuid,p_session_id uuid,p_command text,p_topic_id uuid default null,p_material_id uuid default null,p_kind text default 'theory',p_planned_seconds integer default null,
 p_expected_version integer default null,p_position_seconds integer default null,p_material_completed boolean default false,p_topic_studied boolean default false,p_extra_seconds integer default 0,p_allow_overtime boolean default false
) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); result jsonb; link public.circuit_sessions%rowtype; circuit public.study_circuits%rowtype; elapsed integer; target integer;
begin
 if u is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform 1 from public.profiles where user_id=u for update;
 result:=public.mutate_study_session_core(p_request_id,p_session_id,p_command,p_topic_id,p_material_id,p_kind,p_planned_seconds,p_expected_version,p_position_seconds,p_material_completed,p_topic_studied,p_extra_seconds,p_allow_overtime);
 if p_command='finish' then
  select * into link from public.circuit_sessions where user_id=u and session_id=p_session_id for update;
  if found and not link.credited then
   select focused_seconds into elapsed from public.study_sessions where user_id=u and id=p_session_id and status='completed';
   select * into circuit from public.study_circuits where user_id=u for update;
   if elapsed is not null and circuit.version=link.version and circuit.round=link.round and circuit.position=link.position then
    target:=(circuit.slots->circuit.position->>'seconds')::integer;
    circuit.focused_seconds:=least(target,circuit.focused_seconds+elapsed);
    if circuit.focused_seconds>=target then
     circuit.focused_seconds:=0; circuit.position:=circuit.position+1;
     if circuit.position>=jsonb_array_length(circuit.slots) then circuit.position:=0; circuit.round:=circuit.round+1; end if;
    end if;
    update public.study_circuits set focused_seconds=circuit.focused_seconds,position=circuit.position,round=circuit.round,updated_at=clock_timestamp() where user_id=u;
    update public.circuit_sessions set credited=true where user_id=u and session_id=p_session_id;
   end if;
  end if;
 end if;
 return result;
end;
$$;
revoke all on function public.mutate_study_session(uuid,uuid,text,uuid,uuid,text,integer,integer,integer,boolean,boolean,integer,boolean) from public,anon;
grant execute on function public.mutate_study_session(uuid,uuid,text,uuid,uuid,text,integer,integer,integer,boolean,boolean,integer,boolean) to authenticated;

create function public.start_circuit_session(p_request_id uuid,p_session_id uuid,p_topic_id uuid,p_material_id uuid,p_kind text,p_seconds integer,p_slots jsonb,p_version integer,p_round integer,p_position integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); circuit public.study_circuits%rowtype; slot jsonb; result jsonb;
begin
 if u is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform 1 from public.profiles where user_id=u for update;
 -- A lost start response must remain retryable even after the circuit moves.
 if exists(select 1 from public.session_events where user_id=u and request_id=p_request_id) then
  return public.mutate_study_session(p_request_id,p_session_id,'start',p_topic_id,p_material_id,p_kind,p_seconds);
 end if;
 if p_slots is null or jsonb_typeof(p_slots)<>'array' or jsonb_array_length(p_slots) not between 1 and 100 or octet_length(p_slots::text)>20000 then raise exception 'Invalid circuit' using errcode='23514'; end if;
 for slot in select * from jsonb_array_elements(p_slots) loop
  if slot->>'seconds' is null or slot->>'subjectId' is null or (slot->>'seconds')::integer not between 300 and 10800 or not exists(select 1 from public.subjects where user_id=u and id=(slot->>'subjectId')::uuid) then raise exception 'Invalid subject or duration' using errcode='42501'; end if;
 end loop;
 select * into circuit from public.study_circuits where user_id=u for update;
 if found then
  if circuit.version is distinct from p_version or circuit.round is distinct from p_round or circuit.position is distinct from p_position then raise exception 'Circuit changed' using errcode='40001'; end if;
  if circuit.slots<>p_slots and circuit.position=0 and circuit.focused_seconds=0 then
   update public.study_circuits set version=version+1,slots=p_slots where user_id=u returning * into circuit;
  end if;
 else
  if p_version is distinct from 0 or p_round is distinct from 1 or p_position is distinct from 0 then raise exception 'Circuit changed' using errcode='40001'; end if;
  insert into public.study_circuits(user_id,slots) values(u,p_slots) returning * into circuit;
 end if;
 if p_seconds is null or p_seconds<60 or p_seconds>greatest(case when p_kind='questions' then 300 else 60 end,(circuit.slots->circuit.position->>'seconds')::integer-circuit.focused_seconds) then raise exception 'Invalid remaining time' using errcode='23514'; end if;
 if not exists(select 1 from public.topics where user_id=u and id=p_topic_id and subject_id=(circuit.slots->circuit.position->>'subjectId')::uuid) then raise exception 'Topic outside current slot' using errcode='42501'; end if;
 result:=public.mutate_study_session(p_request_id,p_session_id,'start',p_topic_id,p_material_id,p_kind,p_seconds);
 insert into public.circuit_sessions(user_id,session_id,version,round,position) values(u,p_session_id,circuit.version,circuit.round,circuit.position);
 return result;
end;
$$;
revoke all on function public.start_circuit_session(uuid,uuid,uuid,uuid,text,integer,jsonb,integer,integer,integer) from public,anon;
grant execute on function public.start_circuit_session(uuid,uuid,uuid,uuid,text,integer,jsonb,integer,integer,integer) to authenticated;
-- Synchronize only configuration at an unused round boundary, never study credit/position.
create function public.sync_study_circuit(p_slots jsonb,p_expected_version integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); circuit public.study_circuits%rowtype; slot jsonb;
begin
 if u is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform 1 from public.profiles where user_id=u for update;
 if p_slots is null or jsonb_typeof(p_slots)<>'array' or jsonb_array_length(p_slots) not between 1 and 100 or octet_length(p_slots::text)>20000 then raise exception 'Invalid circuit' using errcode='23514'; end if;
 for slot in select * from jsonb_array_elements(p_slots) loop
  if slot->>'seconds' is null or slot->>'subjectId' is null or (slot->>'seconds')::integer not between 300 and 10800 or not exists(select 1 from public.subjects where user_id=u and id=(slot->>'subjectId')::uuid and active) then raise exception 'Invalid subject or duration' using errcode='42501'; end if;
 end loop;
 select * into circuit from public.study_circuits where user_id=u for update;
 if not found then
  insert into public.study_circuits(user_id,slots) values(u,p_slots) returning * into circuit;
 elsif circuit.version=p_expected_version and circuit.position=0 and circuit.focused_seconds=0 and circuit.slots<>p_slots and not exists(select 1 from public.study_sessions where user_id=u and status in ('running','paused')) then
  update public.study_circuits set slots=p_slots,version=version+1,updated_at=clock_timestamp() where user_id=u returning * into circuit;
 end if;
 return to_jsonb(circuit)-'user_id';
end;
$$;
revoke all on function public.sync_study_circuit(jsonb,integer) from public,anon;
grant execute on function public.sync_study_circuit(jsonb,integer) to authenticated;
create table public.circuit_skips (
 user_id uuid not null references auth.users(id) on delete cascade,version integer not null,round integer not null,position integer not null,
 uncounted_seconds integer not null,created_at timestamptz not null default clock_timestamp(),primary key(user_id,version,round,position)
);
alter table public.circuit_skips enable row level security;
revoke all on public.circuit_skips from public,anon,authenticated;
grant select on public.circuit_skips to authenticated;
create policy own_read on public.circuit_skips for select to authenticated using((select auth.uid())=user_id);
create function public.skip_circuit_position(p_version integer,p_round integer,p_position integer) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); circuit public.study_circuits%rowtype;
begin
 if u is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform 1 from public.profiles where user_id=u for update;
 if exists(select 1 from public.study_sessions where user_id=u and status in ('running','paused')) then raise exception 'Active session' using errcode='55000'; end if;
 select * into circuit from public.study_circuits where user_id=u for update;
 if not found then raise exception 'Circuit unavailable' using errcode='42501'; end if;
 if circuit.version is distinct from p_version or circuit.round is distinct from p_round or circuit.position is distinct from p_position then raise exception 'Circuit changed' using errcode='40001'; end if;
 insert into public.circuit_skips(user_id,version,round,position,uncounted_seconds) values(u,circuit.version,circuit.round,circuit.position,(circuit.slots->circuit.position->>'seconds')::integer-circuit.focused_seconds);
 circuit.position:=circuit.position+1;
 if circuit.position>=jsonb_array_length(circuit.slots) then circuit.position:=0;circuit.round:=circuit.round+1;end if;
 update public.study_circuits set position=circuit.position,round=circuit.round,focused_seconds=0,updated_at=clock_timestamp() where user_id=u;
end;
$$;
revoke all on function public.skip_circuit_position(integer,integer,integer) from public,anon;
grant execute on function public.skip_circuit_position(integer,integer,integer) to authenticated;
commit;
