begin;

create index drive_catalog_source_url on public.drive_catalog(user_id,root_folder_id,url) where available;

-- Parse a bounded server-validated batch once per set operation, never execute model output.
create function private.organization_items(p_items jsonb)
returns table(subject_id uuid,subject_name text,topic_id uuid,topic_title text,sort_order integer,drive_file_id text,is_primary boolean,course_kind text,source_ref jsonb)
language sql immutable set search_path='' as $$
 select i.subject_id,btrim(i.subject_name),i.topic_id,btrim(i.topic_title),i.sort_order,f.drive_file_id,f.is_primary,i.course_kind,i.source_ref
 from jsonb_to_recordset(p_items) i(subject_id uuid,subject_name text,topic_id uuid,topic_title text,sort_order integer,drive_file_id text,is_primary boolean,course_kind text,source_ref jsonb,files jsonb)
 cross join lateral jsonb_to_recordset(coalesce(i.files,jsonb_build_array(jsonb_build_object('drive_file_id',i.drive_file_id,'is_primary',i.is_primary)))) f(drive_file_id text,is_primary boolean)
$$;
revoke all on function private.organization_items(jsonb) from public,anon,authenticated;
create function private.organization_topics(p_items jsonb)
returns table(subject_id uuid,subject_name text,topic_id uuid,topic_title text,sort_order integer,course_kind text,source_ref jsonb)
language sql immutable set search_path='' as $$
 select i.subject_id,btrim(i.subject_name),i.topic_id,btrim(i.topic_title),i.sort_order,i.course_kind,i.source_ref
 from jsonb_to_recordset(p_items) i(subject_id uuid,subject_name text,topic_id uuid,topic_title text,sort_order integer,course_kind text,source_ref jsonb)
$$;
revoke all on function private.organization_topics(jsonb) from public,anon,authenticated;

create or replace function public.apply_drive_organization(p_root_id text,p_run_id uuid,p_items jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); c private.drive_connections%rowtype; n integer;
begin
 if u is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform 1 from public.profiles where user_id=u for update;
 select * into c from private.drive_connections where user_id=u for update;
 if c.user_id is null or c.root_folder_id is distinct from p_root_id then raise exception 'Root inaccessible' using errcode='42501'; end if;
 if c.run_id is distinct from p_run_id or c.sync_status<>'ready' then raise exception 'Complete catalog required' using errcode='40001'; end if;
 if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 20000 then raise exception 'Invalid batch' using errcode='23514'; end if;
 select count(*) into n from private.organization_items(p_items);
 if n not between 1 and 20000 then raise exception 'Invalid expanded batch' using errcode='23514'; end if;
 if exists(select 1 from private.organization_items(p_items) i left join public.drive_catalog d on d.user_id=u and d.drive_file_id=i.drive_file_id and d.root_folder_id=p_root_id and d.available where d.drive_file_id is null)
 then raise exception 'Source inaccessible' using errcode='42501'; end if;
 perform 1 from public.drive_catalog d where d.user_id=u and d.root_folder_id=p_root_id and d.drive_file_id in(select drive_file_id from private.organization_items(p_items)) for share;
 if exists(select 1 from private.organization_topics(p_items) i where i.subject_id is null or i.topic_id is null or i.subject_name is null or char_length(i.subject_name) not between 1 and 160 or i.topic_title is null or char_length(i.topic_title) not between 1 and 240 or i.sort_order is null or i.sort_order not between 0 and 100000 or i.course_kind is null or i.course_kind not in ('base','regular','trilha','revisao','simulado','mentoria','outro') or i.source_ref->>'type' is distinct from 'drive_auto' or i.source_ref->>'rootId' is distinct from p_root_id or coalesce(i.source_ref->>'kind','') not in ('theory','questions') or octet_length(i.source_ref::text)>20000)
 then raise exception 'Invalid organization item' using errcode='23514'; end if;
 if exists(select 1 from private.organization_topics(p_items) i where i.source_ref->>'sourceUrl' is not null and not exists(select 1 from public.drive_catalog d where d.user_id=u and d.root_folder_id=p_root_id and d.url=i.source_ref->>'sourceUrl' and d.available))
 then raise exception 'Trail source inaccessible' using errcode='42501'; end if;
 if exists(select topic_id from private.organization_topics(p_items) group by topic_id having count(distinct jsonb_build_array(lower(subject_name),topic_title,source_ref,sort_order))<>1) or exists(select topic_id from private.organization_items(p_items) group by topic_id having count(distinct drive_file_id) filter(where is_primary)>1 or bool_or(is_primary is null))
 then raise exception 'Conflicting topic' using errcode='23514'; end if;
 if exists(select 1 from private.organization_topics(p_items) i where i.source_ref ? 'activityFileIds' and (jsonb_typeof(i.source_ref->'activityFileIds')<>'array' or jsonb_array_length(i.source_ref->'activityFileIds') not between 1 and 500))
 then raise exception 'Invalid activities' using errcode='23514'; end if;
 if exists(with items as materialized(select topic_id,drive_file_id from private.organization_items(p_items)), refs as(select distinct topic_id,source_ref from private.organization_topics(p_items))
 select 1 from refs i cross join lateral jsonb_array_elements_text(coalesce(i.source_ref->'activityFileIds','[]')) a(id) where not exists(select 1 from items j where j.topic_id=i.topic_id and j.drive_file_id=a.id))
 then raise exception 'Activity source inaccessible' using errcode='42501'; end if;

 insert into public.subjects(id,user_id,name,base_weight,manual_multiplier,active)
 select distinct on(lower(i.subject_name)) i.subject_id,u,i.subject_name,1,1,true from private.organization_topics(p_items) i order by lower(i.subject_name),i.subject_id on conflict do nothing;
 if exists(select 1 from private.organization_topics(p_items) i where not exists(select 1 from public.subjects s where s.user_id=u and lower(btrim(s.name))=lower(i.subject_name) and s.active))
 then raise exception 'Subject inaccessible or inactive' using errcode='42501'; end if;
 if exists(select 1 from private.organization_topics(p_items) i join public.topics t on t.id=i.topic_id join public.subjects s on s.user_id=u and lower(btrim(s.name))=lower(i.subject_name) where t.user_id<>u or t.subject_id<>s.id or t.drive_auto_root is distinct from p_root_id)
 then raise exception 'Topic inaccessible' using errcode='42501'; end if;

 update public.topics set drive_auto_active=false,source_ref=jsonb_build_object('type','drive_auto','rootId',drive_auto_root,'active',false,'kind','theory','trailOrder',null,'barrier',null,'instruction',null,'sourceTitle',null,'sourceUrl',null)::text where user_id=u and drive_auto_root is not null;
 insert into public.topics(id,user_id,subject_id,title,sort_order,source_ref,drive_auto_root,drive_auto_active)
 select distinct on(i.topic_id) i.topic_id,u,s.id,i.topic_title,i.sort_order,i.source_ref::text,p_root_id,true from private.organization_topics(p_items) i join public.subjects s on s.user_id=u and lower(btrim(s.name))=lower(i.subject_name) order by i.topic_id
 on conflict(id) do update set title=excluded.title,sort_order=excluded.sort_order,source_ref=excluded.source_ref,drive_auto_active=true;
 insert into public.materials(user_id,drive_file_id,title,url,mime_type,folder_path,course_kind,duration_seconds,modified_at,available)
 select distinct on(d.drive_file_id) u,d.drive_file_id,left(d.title,240),d.url,d.mime_type,d.folder_path,i.course_kind,d.duration_seconds,coalesce(d.modified_at,clock_timestamp()),true from private.organization_items(p_items) i join public.drive_catalog d on d.user_id=u and d.drive_file_id=i.drive_file_id order by d.drive_file_id,i.sort_order
 on conflict(user_id,drive_file_id) where drive_file_id is not null do update set url=excluded.url,mime_type=excluded.mime_type,folder_path=excluded.folder_path,available=true;
 update public.topic_materials set is_primary=false where user_id=u and topic_id in(select topic_id from private.organization_items(p_items));
 insert into public.topic_materials(user_id,topic_id,material_id,is_primary,sort_order)
 select u,i.topic_id,m.id,bool_or(i.is_primary),min(i.sort_order) from private.organization_items(p_items) i join public.materials m on m.user_id=u and m.drive_file_id=i.drive_file_id group by i.topic_id,m.id
 on conflict(user_id,topic_id,material_id) do update set is_primary=excluded.is_primary,sort_order=excluded.sort_order;
 -- Carry only explicit completion of the corresponding old task/part, not
 -- global completion of a PDF reused by unrelated trail tasks.
 insert into public.study_activity_completions(user_id,topic_id,material_id)
 select distinct u,i.topic_id,m.id from (select distinct topic_id,source_ref from private.organization_topics(p_items)) i
 cross join lateral jsonb_to_recordset(coalesce(i.source_ref->'previousActivities','[]')) a("topicId" uuid,"fileId" text)
 join public.topics old on old.user_id=u and old.id=a."topicId" and old.drive_auto_root=p_root_id
 join public.materials m on m.user_id=u and m.drive_file_id=a."fileId"
 join public.topic_materials old_link on old_link.user_id=u and old_link.topic_id=old.id and old_link.material_id=m.id
 join public.topic_materials new_link on new_link.user_id=u and new_link.topic_id=i.topic_id and new_link.material_id=m.id
 where old.state='studied' or exists(select 1 from public.study_activity_completions done where done.user_id=u and done.topic_id=old.id and done.material_id=m.id)
 on conflict do nothing;
 update public.topics t set state=case when exists(
  select 1 from jsonb_array_elements_text(t.source_ref::jsonb->'activityFileIds') a(id) where not exists(select 1 from public.study_activity_completions done join public.materials m on m.user_id=done.user_id and m.id=done.material_id where done.user_id=u and done.topic_id=t.id and m.drive_file_id=a.id)
 ) then case when t.state='studied' then 'in_progress' else t.state end else 'studied' end
 where t.user_id=u and t.id in(select topic_id from private.organization_items(p_items)) and t.source_ref::jsonb ? 'activityFileIds';
 return n;
end;
$$;

create table public.study_activity_completions (
 user_id uuid not null references auth.users(id) on delete cascade,
 topic_id uuid not null, material_id uuid not null, completed_at timestamptz not null default clock_timestamp(),
 primary key(user_id,topic_id,material_id),
 foreign key(user_id,topic_id,material_id) references public.topic_materials(user_id,topic_id,material_id)
);
alter table public.study_activity_completions enable row level security;
revoke all on public.study_activity_completions from public,anon,authenticated;
grant select on public.study_activity_completions to authenticated;
create policy own_read on public.study_activity_completions for select to authenticated using((select auth.uid())=user_id);

alter function public.mutate_study_session(uuid,uuid,text,uuid,uuid,text,integer,integer,integer,boolean,boolean,integer,boolean) rename to mutate_study_session_loop;
revoke all on function public.mutate_study_session_loop(uuid,uuid,text,uuid,uuid,text,integer,integer,integer,boolean,boolean,integer,boolean) from public,anon,authenticated;
create function public.mutate_study_session(
 p_request_id uuid,p_session_id uuid,p_command text,p_topic_id uuid default null,p_material_id uuid default null,p_kind text default 'theory',p_planned_seconds integer default null,
 p_expected_version integer default null,p_position_seconds integer default null,p_material_completed boolean default false,p_topic_studied boolean default false,p_extra_seconds integer default 0,p_allow_overtime boolean default false
) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 result:=public.mutate_study_session_loop(p_request_id,p_session_id,p_command,p_topic_id,p_material_id,p_kind,p_planned_seconds,p_expected_version,p_position_seconds,p_material_completed,p_topic_studied,p_extra_seconds,p_allow_overtime);
 if p_command='finish' and p_material_completed then
  insert into public.study_activity_completions(user_id,topic_id,material_id)
  select user_id,topic_id,material_id from public.study_sessions where user_id=auth.uid() and id=p_session_id and status='completed' on conflict do nothing;
 end if;
 if p_command='finish' and p_topic_studied then
  update public.topics t set state='in_progress' where t.user_id=auth.uid() and t.id=(select topic_id from public.study_sessions where user_id=auth.uid() and id=p_session_id)
   and t.drive_auto_root is not null and t.source_ref::jsonb ? 'activityFileIds'
   and exists(select 1 from jsonb_array_elements_text(t.source_ref::jsonb->'activityFileIds') a(id) where not exists(select 1 from public.study_activity_completions done join public.materials m on m.user_id=done.user_id and m.id=done.material_id where done.user_id=auth.uid() and done.topic_id=t.id and m.drive_file_id=a.id));
 end if;
 return result;
end;
$$;
revoke all on function public.mutate_study_session(uuid,uuid,text,uuid,uuid,text,integer,integer,integer,boolean,boolean,integer,boolean) from public,anon;
grant execute on function public.mutate_study_session(uuid,uuid,text,uuid,uuid,text,integer,integer,integer,boolean,boolean,integer,boolean) to authenticated;

create table public.question_logs (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 session_id uuid not null, topic_id uuid not null,
 correct integer not null check(correct between 0 and 10000), wrong integer not null check(wrong between 0 and 10000),
 request_id uuid not null, created_at timestamptz not null default clock_timestamp(),
 check(correct+wrong>0),unique(user_id,request_id),
 foreign key(user_id,session_id) references public.study_sessions(user_id,id),
 foreign key(user_id,topic_id) references public.topics(user_id,id)
);
alter table public.question_logs enable row level security;
revoke all on public.question_logs from public,anon,authenticated;
grant select on public.question_logs to authenticated;
create policy own_read on public.question_logs for select to authenticated using((select auth.uid())=user_id);
create function public.record_question_results(p_session_id uuid,p_request_id uuid,p_correct integer,p_wrong integer)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); topic uuid; previous public.question_logs%rowtype;
begin
 if u is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform 1 from public.profiles where user_id=u for update;
 select topic_id into topic from public.study_sessions where user_id=u and id=p_session_id;
 if not found then raise exception 'Session inaccessible' using errcode='42501'; end if;
 select * into previous from public.question_logs where user_id=u and request_id=p_request_id;
 if found then
  if previous.session_id<>p_session_id or previous.correct is distinct from p_correct or previous.wrong is distinct from p_wrong then raise exception 'Request changed' using errcode='40001'; end if;
  return;
 end if;
 insert into public.question_logs(user_id,session_id,topic_id,request_id,correct,wrong) values(u,p_session_id,topic,p_request_id,p_correct,p_wrong);
end;
$$;
revoke all on function public.record_question_results(uuid,uuid,integer,integer) from public,anon;
grant execute on function public.record_question_results(uuid,uuid,integer,integer) to authenticated;

-- Explicitly completed subjects must not strand an unfinished time slot.
-- Skipping their unused time does not grant focus or mark other topics learned.
create function public.settle_finished_circuit()
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); c public.study_circuits%rowtype; current_subject uuid; steps integer:=0; changed boolean:=false;
begin
 if u is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform 1 from public.profiles where user_id=u for update;
 select * into c from public.study_circuits where user_id=u for update;
 if not found then return null; end if;
 if exists(select 1 from public.study_sessions where user_id=u and status in ('running','paused')) then return to_jsonb(c); end if;
 if not exists(select 1 from public.topics t where t.user_id=u and t.state<>'studied' and (t.drive_auto_root is null or t.drive_auto_active) and t.subject_id in(select (s->>'subjectId')::uuid from jsonb_array_elements(c.slots) s)) then return to_jsonb(c); end if;
 while steps<jsonb_array_length(c.slots) loop
  current_subject:=(c.slots->c.position->>'subjectId')::uuid;
  if not exists(select 1 from public.topics t where t.user_id=u and t.subject_id=current_subject and t.state='studied') or exists(select 1 from public.topics t where t.user_id=u and t.subject_id=current_subject and t.state<>'studied' and (t.drive_auto_root is null or t.drive_auto_active)) then exit; end if;
  changed:=true; c.focused_seconds:=0; c.position:=c.position+1;
  if c.position>=jsonb_array_length(c.slots) then c.position:=0; c.round:=c.round+1; end if;
  steps:=steps+1;
 end loop;
 if changed then update public.study_circuits set position=c.position,round=c.round,focused_seconds=c.focused_seconds,updated_at=clock_timestamp() where user_id=u; end if;
 return to_jsonb(c);
end;
$$;
revoke all on function public.settle_finished_circuit() from public,anon;
grant execute on function public.settle_finished_circuit() to authenticated;
commit;
