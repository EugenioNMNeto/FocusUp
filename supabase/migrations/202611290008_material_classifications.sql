begin;
create table public.material_classifications (
  user_id uuid not null references auth.users(id) on delete cascade,
  drive_file_id text not null,
  root_folder_id text not null,
  source_modified_at timestamptz,
  source_title text not null,
  source_path text not null,
  input_hash text not null check(input_hash ~ '^[a-f0-9]{64}$'),
  model text not null check(length(model) between 1 and 160),
  model_digest text not null check(length(model_digest) between 1 and 160),
  prompt_version text not null check(length(prompt_version) between 1 and 160),
  origin text not null check(origin in ('rules','ollama','cache')),
  analysis jsonb check(analysis is null or (jsonb_typeof(analysis)='object' and octet_length(analysis::text)<=16000 and analysis->>'fileId'=drive_file_id)),
  error_code text check(error_code in ('classification_failed','classification_conflict','source_unavailable','import_interrupted')),
  review_status text not null default 'suggested' check(review_status in ('suggested','approved','rejected')),
  reviewed jsonb check(reviewed is null or (jsonb_typeof(reviewed)='object' and octet_length(reviewed::text)<=16000 and reviewed->>'fileId'=drive_file_id)),
  updated_at timestamptz not null default clock_timestamp(),
  primary key(user_id,drive_file_id),
  foreign key(user_id,drive_file_id) references public.drive_catalog(user_id,drive_file_id) on delete cascade,
  check((analysis is not null and error_code is null) or (analysis is null and error_code is not null))
);
alter table public.material_classifications enable row level security;
revoke all on public.material_classifications from public,anon,authenticated;
grant select on public.material_classifications to authenticated;
create policy own_read on public.material_classifications for select to authenticated using((select auth.uid())=user_id);

create function public.save_material_classification(p_user_id uuid,p_connection_id uuid,p_run_id uuid,p_file_id text,p_root_id text,p_modified_at timestamptz,p_hash text,p_model text,p_digest text,p_version text,p_analysis jsonb,p_error text,p_origin text)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=p_user_id; source public.drive_catalog%rowtype; connection private.drive_connections%rowtype;
begin
  perform 1 from public.profiles where user_id=u for update;
  if not found then raise exception 'User unavailable' using errcode='42501'; end if;
  select * into connection from private.drive_connections where user_id=u for update;
  if not found or connection.connection_id is distinct from p_connection_id or connection.run_id is distinct from p_run_id or connection.root_folder_id is distinct from p_root_id or connection.sync_status<>'ready' then raise exception 'Connection changed' using errcode='40001'; end if;
  select * into source from public.drive_catalog where user_id=u and drive_file_id=p_file_id and root_folder_id=p_root_id and available for share;
  if not found then raise exception 'Source inaccessible' using errcode='42501'; end if;
  if source.modified_at is distinct from p_modified_at then raise exception 'Source changed' using errcode='40001'; end if;
  insert into public.material_classifications(user_id,drive_file_id,root_folder_id,source_modified_at,source_title,source_path,input_hash,model,model_digest,prompt_version,analysis,error_code,origin)
    values(u,p_file_id,p_root_id,p_modified_at,source.title,source.folder_path,p_hash,p_model,p_digest,p_version,p_analysis,p_error,p_origin)
    on conflict(user_id,drive_file_id) do update set root_folder_id=excluded.root_folder_id,source_modified_at=excluded.source_modified_at,input_hash=excluded.input_hash,
      model=excluded.model,model_digest=excluded.model_digest,prompt_version=excluded.prompt_version,analysis=excluded.analysis,error_code=excluded.error_code,origin=excluded.origin,updated_at=clock_timestamp(),
      source_title=excluded.source_title,source_path=excluded.source_path,
      review_status=case when material_classifications.source_title=excluded.source_title and material_classifications.source_path=excluded.source_path and material_classifications.source_modified_at is not distinct from excluded.source_modified_at and material_classifications.root_folder_id=excluded.root_folder_id then material_classifications.review_status else 'suggested' end,
      reviewed=case when material_classifications.source_title=excluded.source_title and material_classifications.source_path=excluded.source_path and material_classifications.source_modified_at is not distinct from excluded.source_modified_at and material_classifications.root_folder_id=excluded.root_folder_id then material_classifications.reviewed else null end;
end;
$$;
create function public.review_material_classification(p_file_id text,p_expected_hash text,p_status text,p_reviewed jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); source public.drive_catalog%rowtype; current public.material_classifications%rowtype;
begin
  if u is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select * into source from public.drive_catalog where user_id=u and drive_file_id=p_file_id and available for share;
  if not found then raise exception 'Source inaccessible' using errcode='42501'; end if;
  select * into current from public.material_classifications where user_id=u and drive_file_id=p_file_id for update;
  if not found then raise exception 'Classification inaccessible' using errcode='42501'; end if;
  if p_expected_hash is distinct from current.input_hash or source.modified_at is distinct from current.source_modified_at or source.root_folder_id<>current.root_folder_id or source.title<>current.source_title or source.folder_path<>current.source_path then raise exception 'Source changed' using errcode='40001'; end if;
  if p_status is null or p_status not in ('approved','rejected') or (p_status='approved' and p_reviewed is null) then raise exception 'Invalid review' using errcode='23514'; end if;
  update public.material_classifications set review_status=p_status,reviewed=p_reviewed,updated_at=clock_timestamp() where user_id=u and drive_file_id=p_file_id;
end;
$$;
revoke all on function public.save_material_classification(uuid,uuid,uuid,text,text,timestamptz,text,text,text,text,jsonb,text,text) from public,anon,authenticated;
revoke all on function public.review_material_classification(text,text,text,jsonb) from public,anon;
grant execute on function public.save_material_classification(uuid,uuid,uuid,text,text,timestamptz,text,text,text,text,jsonb,text,text) to service_role;
grant execute on function public.review_material_classification(text,text,text,jsonb) to authenticated;
commit;
