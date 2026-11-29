begin;
alter table public.topics add column drive_auto_root text, add column drive_auto_active boolean not null default true;
create index topics_drive_auto on public.topics(user_id,drive_auto_root) where drive_auto_root is not null;

create table public.drive_documents (
  user_id uuid not null references auth.users(id) on delete cascade,
  drive_file_id text not null,
  root_folder_id text not null,
  modified_at timestamptz,
  steps jsonb not null default '[]' check(jsonb_typeof(steps)='array' and jsonb_array_length(steps)<=200 and octet_length(steps::text)<=1000000),
  error_code text check(error_code in ('inaccessible','invalid_metadata','unavailable','quota','needs_reconnect','no_tasks','partial')),
  analyzed_at timestamptz not null default clock_timestamp(),
  primary key(user_id,drive_file_id),
  foreign key(user_id,drive_file_id) references public.drive_catalog(user_id,drive_file_id) on delete cascade
);
alter table public.drive_documents enable row level security;
revoke all on public.drive_documents from public,anon,authenticated;
grant select on public.drive_documents to authenticated;
create policy own_read on public.drive_documents for select to authenticated using((select auth.uid())=user_id);

create function public.save_drive_analysis(p_user_id uuid,p_connection_id uuid,p_run_id uuid,p_file_id text,p_steps jsonb,p_error text)
returns void language plpgsql security definer set search_path='' as $$
declare c private.drive_connections%rowtype; source public.drive_catalog%rowtype;
begin
  select * into c from private.drive_connections where user_id=p_user_id for update;
  if c.user_id is null or c.connection_id is distinct from p_connection_id or c.run_id is distinct from p_run_id or c.sync_status in ('disconnecting','needs_reconnect') then raise exception 'Connection changed' using errcode='40001'; end if;
  select * into source from public.drive_catalog where user_id=p_user_id and drive_file_id=p_file_id and root_folder_id=c.root_folder_id and available for share;
  if not found or source.mime_type not in ('application/pdf','text/plain','application/vnd.google-apps.document') then raise exception 'Document inaccessible' using errcode='42501'; end if;
  insert into public.drive_documents(user_id,drive_file_id,root_folder_id,modified_at,steps,error_code)
    values(p_user_id,p_file_id,c.root_folder_id,source.modified_at,p_steps,p_error)
    on conflict(user_id,drive_file_id) do update set root_folder_id=excluded.root_folder_id,modified_at=excluded.modified_at,steps=excluded.steps,error_code=excluded.error_code,analyzed_at=clock_timestamp();
end;
$$;
revoke all on function public.save_drive_analysis(uuid,uuid,uuid,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.save_drive_analysis(uuid,uuid,uuid,text,jsonb,text) to service_role;

create function public.apply_drive_organization(p_root_id text,p_run_id uuid,p_items jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); c private.drive_connections%rowtype; item jsonb; source public.drive_catalog%rowtype; subject uuid; topic uuid; material uuid; ref jsonb; n integer:=0;
begin
  if u is null then raise exception 'Authentication required' using errcode='42501'; end if;
  perform 1 from public.profiles where user_id=u for update;
  select * into c from private.drive_connections where user_id=u for update;
  if c.user_id is null or c.root_folder_id is distinct from p_root_id then raise exception 'Root inaccessible' using errcode='42501'; end if;
  if c.run_id is distinct from p_run_id or c.sync_status<>'ready' then raise exception 'Complete catalog required' using errcode='40001'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 20000 then raise exception 'Invalid organization' using errcode='23514'; end if;
  -- Keep all historical topics/progress, but only this organization feeds the automatic plan.
  update public.topics set drive_auto_active=false,source_ref=jsonb_build_object('type','drive_auto','rootId',drive_auto_root,'active',false,'kind','theory','trailOrder',null,'barrier',null,'instruction',null,'sourceTitle',null,'sourceUrl',null)::text
    where user_id=u and drive_auto_root is not null;
  for item in select * from jsonb_array_elements(p_items) loop
    select * into source from public.drive_catalog where user_id=u and drive_file_id=item->>'drive_file_id' and root_folder_id=p_root_id and available for share;
    if not found then raise exception 'Source inaccessible' using errcode='42501'; end if;
    if nullif(btrim(item->>'subject_name'),'') is null then raise exception 'Subject required' using errcode='23514'; end if;
    insert into public.subjects(id,user_id,name,base_weight,manual_multiplier,active)
      values((item->>'subject_id')::uuid,u,btrim(item->>'subject_name'),1,1,true) on conflict do nothing;
    select id into subject from public.subjects where user_id=u and lower(btrim(name))=lower(btrim(item->>'subject_name')) and active;
    if not found then raise exception 'Subject inaccessible or inactive' using errcode='42501'; end if;
    topic:=(item->>'topic_id')::uuid; ref:=item->'source_ref';
    if ref->>'type' is distinct from 'drive_auto' or ref->>'rootId' is distinct from p_root_id or ref->>'kind' not in ('theory','questions') or octet_length(ref::text)>10000 then raise exception 'Invalid provenance' using errcode='23514'; end if;
    if ref->>'sourceUrl' is not null and not exists(select 1 from public.drive_catalog d where d.user_id=u and d.root_folder_id=p_root_id and d.url=ref->>'sourceUrl' and d.available) then raise exception 'Trail source inaccessible' using errcode='42501'; end if;
    insert into public.topics(id,user_id,subject_id,title,sort_order,source_ref,drive_auto_root,drive_auto_active)
      values(topic,u,subject,btrim(item->>'topic_title'),(item->>'sort_order')::integer,ref::text,p_root_id,true)
      on conflict(id) do update set title=excluded.title,sort_order=excluded.sort_order,source_ref=excluded.source_ref,drive_auto_active=true
      where topics.user_id=u and topics.subject_id=subject and topics.drive_auto_root=p_root_id;
    perform 1 from public.topics where id=topic and user_id=u and subject_id=subject and drive_auto_root=p_root_id and drive_auto_active;
    if not found then raise exception 'Topic inaccessible' using errcode='42501'; end if;
    insert into public.materials(user_id,drive_file_id,title,url,mime_type,folder_path,course_kind,duration_seconds,modified_at,available)
      values(u,source.drive_file_id,left(source.title,240),source.url,source.mime_type,source.folder_path,item->>'course_kind',source.duration_seconds,coalesce(source.modified_at,clock_timestamp()),true)
      on conflict(user_id,drive_file_id) where drive_file_id is not null do update set url=excluded.url,mime_type=excluded.mime_type,folder_path=excluded.folder_path,available=true returning id into material;
    if (item->>'is_primary')::boolean then update public.topic_materials set is_primary=false where user_id=u and topic_id=topic; end if;
    insert into public.topic_materials(user_id,topic_id,material_id,is_primary,sort_order) values(u,topic,material,(item->>'is_primary')::boolean,(item->>'sort_order')::integer)
      on conflict(user_id,topic_id,material_id) do update set is_primary=excluded.is_primary,sort_order=excluded.sort_order;
    n:=n+1;
  end loop;
  return n;
end;
$$;
revoke all on function public.apply_drive_organization(text,uuid,jsonb) from public,anon;
grant execute on function public.apply_drive_organization(text,uuid,jsonb) to authenticated;
commit;
