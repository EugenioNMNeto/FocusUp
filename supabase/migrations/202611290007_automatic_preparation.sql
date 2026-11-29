begin;
create table private.drive_preparations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  id uuid not null, root_id text not null check(root_id ~ '^[A-Za-z0-9_-]{10,200}$'), resource_key text,
  status text not null check(status in ('active','paused','ready')), created_at timestamptz not null default clock_timestamp(),
  consent_attempted boolean not null default false,
  connection_id uuid, expected_run_id uuid, initial_root_id text, initialized boolean not null default false,
  lease_id uuid, lease_expires_at timestamptz
);
alter table private.drive_preparations enable row level security;
revoke all on private.drive_preparations from public,anon,authenticated;

create function public.drive_preparation(p_operation text,p_id uuid default null,p_payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); j private.drive_preparations%rowtype; c private.drive_connections%rowtype; n integer;
begin
  if u is null then raise exception 'Authentication required' using errcode='42501'; end if;
  -- Same lock order for lifecycle, apply and timer; no network work inside a transaction.
  perform 1 from auth.users where id=u for update;
  perform 1 from public.profiles where user_id=u for update;
  select * into j from private.drive_preparations where user_id=u for update;
  if p_operation='read' then return case when j.user_id is null then null else to_jsonb(j) end; end if;
  select * into c from private.drive_connections where user_id=u for update;
  if p_operation='start' then
    if p_id is null or p_payload->>'root_id' is null then raise exception 'Invalid preparation' using errcode='23514'; end if;
    insert into private.drive_preparations(user_id,id,root_id,resource_key,status,connection_id,expected_run_id,initial_root_id,initialized)
      values(u,p_id,p_payload->>'root_id',p_payload->>'resource_key','active',c.connection_id,c.run_id,c.root_folder_id,coalesce(c.root_folder_id=(p_payload->>'root_id') and c.run_id is not null,false))
      on conflict(user_id) do update set id=excluded.id,root_id=excluded.root_id,resource_key=excluded.resource_key,status='active',created_at=clock_timestamp(),consent_attempted=false,
        connection_id=excluded.connection_id,expected_run_id=excluded.expected_run_id,initial_root_id=excluded.initial_root_id,initialized=coalesce(excluded.initialized,false),lease_id=null,lease_expires_at=null
      returning * into j;
    return to_jsonb(j);
  end if;
  if j.user_id is null or j.id is distinct from p_id then raise exception 'Preparation changed' using errcode='40001'; end if;
  if p_operation='pause' then
    if j.status<>'ready' then update private.drive_preparations set status='paused',lease_id=null,lease_expires_at=null where user_id=u returning * into j; end if;
    return to_jsonb(j);
  end if;
  if p_operation='resume' then
    if j.status='paused' then update private.drive_preparations set status='active' where user_id=u returning * into j; end if;
    return to_jsonb(j);
  end if;
  if j.status<>'active' then raise exception 'Preparation not active' using errcode='55000'; end if;
  if p_operation='consent' then update private.drive_preparations set consent_attempted=true where user_id=u returning * into j; return to_jsonb(j); end if;
  if p_operation='bind' then
    if not j.consent_attempted or c.user_id is null then raise exception 'Consent not started' using errcode='42501'; end if;
    update private.drive_preparations set connection_id=c.connection_id,expected_run_id=c.run_id,initial_root_id=c.root_folder_id,
      initialized=coalesce(c.root_folder_id=j.root_id and c.run_id is not null,false),lease_id=null,lease_expires_at=null where user_id=u returning * into j;
    return to_jsonb(j);
  end if;
  if c.user_id is null or c.connection_id is distinct from j.connection_id or c.run_id is distinct from j.expected_run_id
    or c.root_folder_id is distinct from (case when j.initialized then j.root_id else j.initial_root_id end) or c.sync_status='disconnecting' then
    raise exception 'Connection or scan changed' using errcode='40001';
  end if;
  if p_operation='lease' then
    if j.lease_id is not null and j.lease_expires_at>clock_timestamp() then raise exception 'Preparation busy' using errcode='55000'; end if;
    update private.drive_preparations set lease_id=(p_payload->>'lease_id')::uuid,lease_expires_at=clock_timestamp()+interval '120 seconds' where user_id=u returning * into j;
    return to_jsonb(j);
  end if;
  if j.lease_id is null or j.lease_id is distinct from (p_payload->>'lease_id')::uuid or j.lease_expires_at<=clock_timestamp() then raise exception 'Lease changed' using errcode='40001'; end if;
  if p_operation='release' then update private.drive_preparations set lease_id=null,lease_expires_at=null where user_id=u; return jsonb_build_object('ok',true); end if;
  if p_operation='begin' then
    if j.initialized or p_payload->>'root_id' is distinct from j.root_id then raise exception 'Preparation root changed' using errcode='40001'; end if;
    perform public.drive_backend('begin_scan',u,j.connection_id,p_payload);
    update private.drive_preparations set initialized=true,initial_root_id=root_id,expected_run_id=(p_payload->>'run_id')::uuid,lease_id=null,lease_expires_at=null where user_id=u returning * into j;
    return to_jsonb(j);
  end if;
  if p_operation='apply' then
    if not j.initialized then raise exception 'Scan not initialized' using errcode='40001'; end if;
    n:=public.apply_drive_organization(j.root_id,j.expected_run_id,p_payload->'items');
    update private.drive_preparations set status='ready',lease_id=null,lease_expires_at=null where user_id=u returning * into j;
    return jsonb_build_object('job',to_jsonb(j),'items',n);
  end if;
  raise exception 'Unknown operation' using errcode='23514';
end;
$$;
revoke all on function public.drive_preparation(text,uuid,jsonb) from public,anon;
grant execute on function public.drive_preparation(text,uuid,jsonb) to authenticated;
commit;
