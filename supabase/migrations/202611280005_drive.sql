begin;
create schema if not exists private;
revoke all on schema private from public,anon,authenticated;
create table private.drive_oauth_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  attempt_id uuid not null, created_at timestamptz not null default clock_timestamp()
);
alter table private.drive_oauth_attempts enable row level security;
revoke all on private.drive_oauth_attempts from public,anon,authenticated;
create table private.drive_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  connection_id uuid not null,
  google_permission_id text not null check(char_length(google_permission_id) between 1 and 200),
  encrypted_refresh_token text not null check(encrypted_refresh_token like 'v1.%'),
  encrypted_access_token text not null check(encrypted_access_token like 'v1.%'),
  access_expires_at timestamptz not null,
  scopes text[] not null check('https://www.googleapis.com/auth/drive.metadata.readonly'=any(scopes)),
  root_folder_id text, root_name text, root_resource_key text,
  run_id uuid, cursor jsonb,
  sync_status text not null default 'connected' check(sync_status in ('connected','syncing','ready','partial','error','needs_reconnect','disconnecting')),
  error_code text, lease_id uuid, lease_expires_at timestamptz,
  last_synced_at timestamptz, updated_at timestamptz not null default now()
);
alter table private.drive_connections enable row level security;
revoke all on private.drive_connections from public,anon,authenticated;

create table public.drive_catalog (
  user_id uuid not null references auth.users(id) on delete cascade,
  drive_file_id text not null check(drive_file_id ~ '^[A-Za-z0-9_-]{10,200}$'),
  root_folder_id text not null check(root_folder_id ~ '^[A-Za-z0-9_-]{10,200}$'),
  title text not null check(char_length(title) between 1 and 1024),
  url text not null check(char_length(url)<=4096 and url ~ '^https://(drive|docs)\.google\.com/'),
  mime_type text not null check(char_length(mime_type)<=200),
  folder_path text not null check(char_length(folder_path)<=2048),
  duration_seconds integer check(duration_seconds between 0 and 864000),
  modified_at timestamptz, available boolean not null default true,
  last_seen_run uuid not null,
  primary key(user_id,drive_file_id)
);
alter table public.drive_catalog enable row level security;
revoke all on public.drive_catalog from public,anon,authenticated;
grant select on public.drive_catalog to authenticated;
create policy own_read on public.drive_catalog for select to authenticated using((select auth.uid())=user_id);
create index drive_catalog_root on public.drive_catalog(user_id,root_folder_id,available,title);

-- Backend-only gateway. The server obtains p_user_id from Supabase Auth, never from a form.
-- Private schema stays outside the Data API; neither anon nor authenticated can call this RPC.
create function public.drive_backend(p_operation text,p_user_id uuid,p_connection_id uuid default null,p_payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare c private.drive_connections%rowtype; item jsonb; refresh_cipher text; same_account boolean; next_status text;
begin
  if p_user_id is null then raise exception 'User required' using errcode='23514'; end if;
  -- Serialize lifecycle changes even before the first connection exists.
  perform 1 from auth.users where id=p_user_id for update;
  select * into c from private.drive_connections where user_id=p_user_id for update;
  if p_operation='read' then return case when c.user_id is null then null else to_jsonb(c) end; end if;
  if p_operation='oauth_begin' then
    if c.sync_status='disconnecting' then raise exception 'Disconnect in progress' using errcode='55000'; end if;
    insert into private.drive_oauth_attempts(user_id,attempt_id) values(p_user_id,(p_payload->>'attempt_id')::uuid)
      on conflict(user_id) do update set attempt_id=excluded.attempt_id,created_at=clock_timestamp();
    return jsonb_build_object('ok',true);
  end if;
  if p_operation='connect' then
    if c.sync_status='disconnecting' then raise exception 'Disconnect in progress' using errcode='55000'; end if;
    if not exists(select 1 from private.drive_oauth_attempts where user_id=p_user_id and attempt_id=(p_payload->>'attempt_id')::uuid and created_at>clock_timestamp()-interval '10 minutes') then
      raise exception 'Authorization changed or expired' using errcode='40001';
    end if;
    same_account:=c.google_permission_id=(p_payload->>'account_id');
    refresh_cipher:=coalesce(nullif(p_payload->>'refresh_cipher',''),case when same_account then c.encrypted_refresh_token end);
    if refresh_cipher is null then raise exception 'Refresh token required for this Google account' using errcode='23514'; end if;
    next_status:=case when same_account and c.cursor is not null and jsonb_array_length(c.cursor->'queue')>0 then 'syncing' when same_account and c.root_folder_id is not null then case when coalesce((c.cursor->>'partial')::boolean,false) then 'partial' else 'ready' end else 'connected' end;
    insert into private.drive_connections(user_id,connection_id,google_permission_id,encrypted_refresh_token,encrypted_access_token,access_expires_at,scopes,root_folder_id,root_name,root_resource_key,run_id,cursor,sync_status,last_synced_at)
      values(p_user_id,p_connection_id,p_payload->>'account_id',refresh_cipher,p_payload->>'access_cipher',(p_payload->>'expires_at')::timestamptz,
        array(select jsonb_array_elements_text(p_payload->'scopes')),case when same_account then c.root_folder_id end,case when same_account then c.root_name end,case when same_account then c.root_resource_key end,case when same_account then c.run_id end,case when same_account then c.cursor end,next_status,case when same_account then c.last_synced_at end)
      on conflict(user_id) do update set connection_id=excluded.connection_id,google_permission_id=excluded.google_permission_id,
        encrypted_refresh_token=excluded.encrypted_refresh_token,encrypted_access_token=excluded.encrypted_access_token,access_expires_at=excluded.access_expires_at,scopes=excluded.scopes,
        root_folder_id=excluded.root_folder_id,root_name=excluded.root_name,root_resource_key=excluded.root_resource_key,run_id=excluded.run_id,cursor=excluded.cursor,sync_status=excluded.sync_status,
        lease_id=null,lease_expires_at=null,error_code=null,last_synced_at=excluded.last_synced_at,updated_at=clock_timestamp();
    delete from private.drive_oauth_attempts where user_id=p_user_id;
    return jsonb_build_object('ok',true);
  end if;
  if c.user_id is null or c.connection_id is distinct from p_connection_id then raise exception 'Connection changed' using errcode='40001'; end if;
  if p_operation='disconnect_begin' then
    if c.sync_status='disconnecting' then
      if c.lease_expires_at>clock_timestamp() then raise exception 'Disconnect in progress' using errcode='55000'; end if;
      -- Recovery only clears local credentials; it must not start a second remote revocation.
      return to_jsonb(c);
    end if;
    delete from private.drive_oauth_attempts where user_id=p_user_id;
    update private.drive_connections set sync_status='disconnecting',lease_id=null,lease_expires_at=clock_timestamp()+interval '90 seconds' where user_id=p_user_id;
    return to_jsonb(c);
  end if;
  if p_operation='delete' then
    if c.sync_status<>'disconnecting' then raise exception 'Disconnect not started' using errcode='55000'; end if;
    delete from private.drive_connections where user_id=p_user_id;
    return jsonb_build_object('ok',true);
  end if;
  if c.sync_status='disconnecting' then raise exception 'Disconnect in progress' using errcode='55000'; end if;
  if p_operation='reconnect' then
    update private.drive_connections set sync_status='needs_reconnect',error_code='needs_reconnect',lease_id=null,lease_expires_at=null,updated_at=clock_timestamp() where user_id=p_user_id;
    return jsonb_build_object('ok',true);
  end if;
  if p_operation='token' then
    update private.drive_connections set encrypted_access_token=p_payload->>'access_cipher',access_expires_at=(p_payload->>'expires_at')::timestamptz,
      encrypted_refresh_token=coalesce(nullif(p_payload->>'refresh_cipher',''),encrypted_refresh_token),updated_at=clock_timestamp() where user_id=p_user_id;
    return jsonb_build_object('ok',true);
  end if;
  if p_operation='begin_scan' then
    if c.sync_status='needs_reconnect' then raise exception 'Reconnect required' using errcode='42501'; end if;
    if p_payload->>'root_id' !~ '^[A-Za-z0-9_-]{10,200}$' or jsonb_typeof(p_payload->'cursor'->'queue') is distinct from 'array' then raise exception 'Invalid scan' using errcode='23514'; end if;
    update private.drive_connections set root_folder_id=p_payload->>'root_id',root_name=p_payload->>'root_name',root_resource_key=p_payload->>'resource_key',
      run_id=(p_payload->>'run_id')::uuid,cursor=p_payload->'cursor',sync_status='syncing',lease_id=null,lease_expires_at=null,error_code=null,updated_at=clock_timestamp() where user_id=p_user_id;
    return jsonb_build_object('ok',true);
  end if;
  if c.run_id is distinct from (p_payload->>'run_id')::uuid then raise exception 'Scan changed' using errcode='40001'; end if;
  if p_operation='lease' then
    if c.sync_status not in ('syncing','error') or jsonb_array_length(c.cursor->'queue')<1 then raise exception 'No resumable scan' using errcode='55000'; end if;
    if c.lease_id is not null and c.lease_expires_at>clock_timestamp() then raise exception 'Scan busy' using errcode='55000'; end if;
    update private.drive_connections set lease_id=(p_payload->>'lease_id')::uuid,lease_expires_at=clock_timestamp()+interval '90 seconds',sync_status='syncing',error_code=null where user_id=p_user_id returning * into c;
    return to_jsonb(c);
  end if;
  if c.lease_id is null or c.lease_id is distinct from (p_payload->>'lease_id')::uuid or c.lease_expires_at<=clock_timestamp() then raise exception 'Lease changed' using errcode='40001'; end if;
  if p_operation='fail' then
    if p_payload->>'error_code' not in ('needs_reconnect','quota','inaccessible','unavailable','invalid_metadata','configuration') then raise exception 'Invalid error code' using errcode='23514'; end if;
    update private.drive_connections set sync_status=case when p_payload->>'error_code'='needs_reconnect' then 'needs_reconnect' else 'error' end,
      error_code=p_payload->>'error_code',lease_id=null,lease_expires_at=null,updated_at=clock_timestamp() where user_id=p_user_id;
    return jsonb_build_object('ok',true);
  end if;
  if p_operation<>'commit' then raise exception 'Unknown operation' using errcode='23514'; end if;
  next_status:=p_payload->>'status';
  if next_status not in ('syncing','ready','partial') or jsonb_typeof(p_payload->'files') is distinct from 'array' or jsonb_array_length(p_payload->'files')>100
    or jsonb_typeof(p_payload->'cursor'->'queue') is distinct from 'array' then raise exception 'Invalid page' using errcode='23514'; end if;
  if next_status='ready' and (jsonb_array_length(p_payload->'cursor'->'queue')<>0 or coalesce((p_payload->'cursor'->>'partial')::boolean,true)) then raise exception 'Incomplete scan cannot mark absences' using errcode='23514'; end if;
  for item in select * from jsonb_array_elements(p_payload->'files') loop
    insert into public.drive_catalog(user_id,drive_file_id,root_folder_id,title,url,mime_type,folder_path,duration_seconds,modified_at,last_seen_run)
      values(p_user_id,item->>'drive_file_id',c.root_folder_id,item->>'title',item->>'url',item->>'mime_type',item->>'folder_path',(item->>'duration_seconds')::integer,(item->>'modified_at')::timestamptz,c.run_id)
      on conflict(user_id,drive_file_id) do update set root_folder_id=excluded.root_folder_id,title=excluded.title,url=excluded.url,mime_type=excluded.mime_type,
        folder_path=excluded.folder_path,duration_seconds=excluded.duration_seconds,modified_at=excluded.modified_at,last_seen_run=excluded.last_seen_run,available=true;
  end loop;
  if next_status='ready' then
    update public.drive_catalog set available=false where user_id=p_user_id and root_folder_id=c.root_folder_id and last_seen_run is distinct from c.run_id;
    update public.materials m set available=false where m.user_id=p_user_id and exists(select 1 from public.drive_catalog d where d.user_id=p_user_id and d.root_folder_id=c.root_folder_id and d.drive_file_id=m.drive_file_id and not d.available);
  end if;
  update private.drive_connections set cursor=p_payload->'cursor',sync_status=next_status,lease_id=null,lease_expires_at=null,error_code=null,
    last_synced_at=case when next_status='ready' then clock_timestamp() else last_synced_at end,updated_at=clock_timestamp() where user_id=p_user_id;
  return jsonb_build_object('ok',true);
end;
$$;
revoke all on function public.drive_backend(text,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.drive_backend(text,uuid,uuid,jsonb) to service_role;

-- Locking requires UPDATE privilege in PostgreSQL. Keep catalog clients read-only
-- and expose only a scoped, authenticated read-with-lock for the import transaction.
create function public.lock_drive_source(p_file_id text) returns public.drive_catalog
language plpgsql security definer set search_path='' as $$
declare source public.drive_catalog%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select * into source from public.drive_catalog where user_id=auth.uid() and drive_file_id=p_file_id and available for share;
  if not found then raise exception 'Source not accessible' using errcode='42501'; end if;
  return source;
end;
$$;
revoke all on function public.lock_drive_source(text) from public,anon;
grant execute on function public.lock_drive_source(text) to authenticated;

create function public.import_drive_items(p_subject_id uuid,p_subject_name text,p_items jsonb)
returns void language plpgsql security invoker set search_path='' as $$
declare v_user uuid:=auth.uid(); item jsonb; source public.drive_catalog%rowtype; topic uuid; material uuid;
begin
  if v_user is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_subject_id is null or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 20 then raise exception 'Invalid import' using errcode='23514'; end if;
  if nullif(btrim(p_subject_name),'') is not null then
    insert into public.subjects(id,user_id,name,base_weight,manual_multiplier,active) values(p_subject_id,v_user,btrim(p_subject_name),1,1,true) on conflict(id) do nothing;
  end if;
  perform 1 from public.subjects where user_id=v_user and id=p_subject_id and active;
  if not found then raise exception 'Subject not accessible' using errcode='42501'; end if;
  for item in select * from jsonb_array_elements(p_items) loop
    source:=public.lock_drive_source(item->>'drive_file_id');
    topic:=(item->>'topic_id')::uuid;
    if nullif(item->>'topic_title','') is not null then
      insert into public.topics(id,user_id,subject_id,title,sort_order) values(topic,v_user,p_subject_id,btrim(item->>'topic_title'),(item->>'sort_order')::integer) on conflict(id) do nothing;
    end if;
    perform 1 from public.topics where user_id=v_user and id=topic and subject_id=p_subject_id for update;
    if not found then raise exception 'Topic not accessible' using errcode='42501'; end if;
    insert into public.materials(user_id,drive_file_id,title,url,mime_type,folder_path,duration_seconds,modified_at,available,course_kind,teacher)
      values(v_user,source.drive_file_id,btrim(item->>'title'),source.url,source.mime_type,source.folder_path,(item->>'duration_seconds')::integer,coalesce(source.modified_at,now()),true,item->>'course_kind',coalesce(item->>'teacher',''))
      on conflict(user_id,drive_file_id) where drive_file_id is not null do update set title=excluded.title,url=excluded.url,mime_type=excluded.mime_type,
        folder_path=excluded.folder_path,duration_seconds=excluded.duration_seconds,modified_at=excluded.modified_at,available=true,course_kind=excluded.course_kind,teacher=excluded.teacher returning id into material;
    if (item->>'is_primary')::boolean then update public.topic_materials set is_primary=false where user_id=v_user and topic_id=topic; end if;
    insert into public.topic_materials(user_id,topic_id,material_id,is_primary,sort_order) values(v_user,topic,material,(item->>'is_primary')::boolean,(item->>'sort_order')::integer)
      on conflict(user_id,topic_id,material_id) do update set is_primary=excluded.is_primary,sort_order=excluded.sort_order;
  end loop;
end;
$$;
revoke all on function public.import_drive_items(uuid,text,jsonb) from public,anon;
grant execute on function public.import_drive_items(uuid,text,jsonb) to authenticated;
commit;
