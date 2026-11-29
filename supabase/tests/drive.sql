-- Local/disposable database only. No real OAuth credentials or materials.
begin;
insert into auth.users(id,email) values('00000000-0000-4000-8000-000000000001','drive-a@example.invalid'),('00000000-0000-4000-8000-000000000002','drive-b@example.invalid');
set local role service_role;
select public.drive_backend('oauth_begin','00000000-0000-4000-8000-000000000001',null,'{"attempt_id":"60000000-0000-4000-8000-000000000001"}');
select public.drive_backend('connect','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',jsonb_build_object('attempt_id','60000000-0000-4000-8000-000000000001','account_id','google-a','refresh_cipher','v1.fixture.refresh','access_cipher','v1.fixture.access','expires_at',now()+interval '1 hour','scopes',jsonb_build_array('https://www.googleapis.com/auth/drive.metadata.readonly')));
-- Null refresh token is preserved only for the same Drive identity.
select public.drive_backend('oauth_begin','00000000-0000-4000-8000-000000000001',null,'{"attempt_id":"60000000-0000-4000-8000-000000000001"}');
select public.drive_backend('connect','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',jsonb_build_object('attempt_id','60000000-0000-4000-8000-000000000001','account_id','google-a','access_cipher','v1.fixture.access2','expires_at',now()+interval '1 hour','scopes',jsonb_build_array('https://www.googleapis.com/auth/drive.metadata.readonly')));
do $$ begin
  if public.drive_backend('read','00000000-0000-4000-8000-000000000001')->>'encrypted_refresh_token'<>'v1.fixture.refresh' then raise exception 'FAIL: null refresh erased connection'; end if;
  begin
    perform public.drive_backend('oauth_begin','00000000-0000-4000-8000-000000000001',null,'{"attempt_id":"60000000-0000-4000-8000-000000000001"}');
    perform public.drive_backend('connect','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',jsonb_build_object('attempt_id','60000000-0000-4000-8000-000000000001','account_id','other-account','access_cipher','v1.fixture.access2','expires_at',now()+interval '1 hour','scopes',jsonb_build_array('https://www.googleapis.com/auth/drive.metadata.readonly')));
    raise exception 'FAIL: cross-account refresh reused';
  exception when check_violation then null; end;
end $$;
select public.drive_backend('begin_scan','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','{"root_id":"1234567890_root","root_name":"Curso real","run_id":"20000000-0000-4000-8000-000000000001","cursor":{"rootId":"1234567890_root","rootName":"Curso real","queue":[{"id":"1234567890_root","path":"Curso real","depth":0,"resourceKey":null,"pageToken":null}],"visited":["1234567890_root"],"seen":[],"skippedShortcuts":0,"partial":false}}');
select public.drive_backend('lease','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','{"run_id":"20000000-0000-4000-8000-000000000001","lease_id":"30000000-0000-4000-8000-000000000001"}');
select public.drive_backend('commit','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','{"run_id":"20000000-0000-4000-8000-000000000001","lease_id":"30000000-0000-4000-8000-000000000001","status":"ready","cursor":{"queue":[],"partial":false},"files":[{"drive_file_id":"1234567890_fileA","title":"Nome real do arquivo","url":"https://drive.google.com/open?id=1234567890_fileA","mime_type":"application/pdf","folder_path":"Curso real","duration_seconds":90,"modified_at":null}]}');
reset role;
insert into public.drive_catalog(user_id,drive_file_id,root_folder_id,title,url,mime_type,folder_path,last_seen_run) values('00000000-0000-4000-8000-000000000002','1234567890_fileB','1234567890_root','Foreign','https://drive.google.com/open?id=1234567890_fileB','application/pdf','Other','20000000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$ begin
  if (select count(*) from public.drive_catalog)<>1 then raise exception 'FAIL: catalog isolation'; end if;
  begin perform * from private.drive_connections; raise exception 'FAIL: private tokens readable'; exception when insufficient_privilege then null; end;
  begin perform public.drive_backend('read','00000000-0000-4000-8000-000000000001'); raise exception 'FAIL: backend RPC callable by user'; exception when insufficient_privilege then null; end;
  begin update public.drive_catalog set title='Spoofed'; raise exception 'FAIL: client catalog write'; exception when insufficient_privilege then null; end;
end $$;
select public.import_drive_items('40000000-0000-4000-8000-000000000001','Disciplina confirmada','[{"drive_file_id":"1234567890_fileA","title":"Nome revisado","topic_id":"50000000-0000-4000-8000-000000000001","topic_title":"Assunto confirmado","sort_order":0,"duration_seconds":90,"is_primary":true,"course_kind":"regular","teacher":""}]');
reset role;
insert into public.material_progress(user_id,material_id,position_seconds) select user_id,id,30 from public.materials where drive_file_id='1234567890_fileA';
set local role authenticated;
select public.import_drive_items('40000000-0000-4000-8000-000000000001',null,'[{"drive_file_id":"1234567890_fileA","title":"Nome revisado","topic_id":"50000000-0000-4000-8000-000000000001","topic_title":"Assunto confirmado","sort_order":0,"duration_seconds":90,"is_primary":true,"course_kind":"regular","teacher":""}]');
do $$ begin
  if (select count(*) from public.materials)<>1 or (select position_seconds from public.material_progress)<>30 then raise exception 'FAIL: duplicate import or progress loss'; end if;
  begin
    perform public.import_drive_items('40000000-0000-4000-8000-000000000002','Transient','[
      {"drive_file_id":"1234567890_fileA","title":"Mutated","topic_id":"50000000-0000-4000-8000-000000000002","topic_title":"Transient","sort_order":0,"duration_seconds":null,"is_primary":true,"course_kind":"regular","teacher":""},
      {"drive_file_id":"1234567890_fileB","title":"Foreign","topic_id":"50000000-0000-4000-8000-000000000003","topic_title":"Foreign","sort_order":1,"duration_seconds":null,"is_primary":false,"course_kind":"regular","teacher":""}]');
    raise exception 'FAIL: foreign import';
  exception when insufficient_privilege then null; end;
  if exists(select 1 from public.subjects where name='Transient') or (select title from public.materials)<>'Nome revisado' then raise exception 'FAIL: partial import persisted'; end if;
end $$;
set local role service_role;
select public.drive_backend('begin_scan','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','{"root_id":"1234567890_root","root_name":"Curso real","run_id":"20000000-0000-4000-8000-000000000002","cursor":{"queue":[{"id":"1234567890_root"}],"partial":false}}');
select public.drive_backend('lease','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','{"run_id":"20000000-0000-4000-8000-000000000002","lease_id":"30000000-0000-4000-8000-000000000002"}');
do $$ begin
  begin perform public.drive_backend('lease','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','{"run_id":"20000000-0000-4000-8000-000000000002","lease_id":"30000000-0000-4000-8000-000000000003"}'); raise exception 'FAIL: concurrent lease'; exception when object_not_in_prerequisite_state then null; end;
  begin perform public.drive_backend('commit','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','{"run_id":"20000000-0000-4000-8000-000000000002","lease_id":"30000000-0000-4000-8000-000000000003","status":"ready","files":[],"cursor":{"queue":[],"partial":false}}'); raise exception 'FAIL: stale lease'; exception when serialization_failure then null; end;
end $$;
select public.drive_backend('commit','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','{"run_id":"20000000-0000-4000-8000-000000000002","lease_id":"30000000-0000-4000-8000-000000000002","status":"partial","files":[],"cursor":{"queue":[],"partial":true}}');
reset role;
do $$ begin if exists(select 1 from public.drive_catalog where user_id='00000000-0000-4000-8000-000000000001' and not available) then raise exception 'FAIL: partial scan marked missing'; end if; end $$;
set local role service_role;
select public.drive_backend('begin_scan','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','{"root_id":"1234567890_root","root_name":"Curso real","run_id":"20000000-0000-4000-8000-000000000003","cursor":{"queue":[{"id":"1234567890_root"}],"partial":false}}');
select public.drive_backend('lease','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','{"run_id":"20000000-0000-4000-8000-000000000003","lease_id":"30000000-0000-4000-8000-000000000003"}');
select public.drive_backend('commit','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','{"run_id":"20000000-0000-4000-8000-000000000003","lease_id":"30000000-0000-4000-8000-000000000003","status":"ready","files":[],"cursor":{"queue":[],"partial":false}}');
select public.drive_backend('oauth_begin','00000000-0000-4000-8000-000000000001',null,'{"attempt_id":"60000000-0000-4000-8000-000000000001"}');
select public.drive_backend('disconnect_begin','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001');
do $$ begin
  begin perform public.drive_backend('disconnect_begin','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001'); raise exception 'FAIL: duplicate remote revocation allowed'; exception when object_not_in_prerequisite_state then null; end;
end $$;
select public.drive_backend('delete','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001');
do $$ begin
  if public.drive_backend('read','00000000-0000-4000-8000-000000000001') is not null then raise exception 'FAIL: tokens retained'; end if;
  begin perform public.drive_backend('token','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','{}'); raise exception 'FAIL: disconnected worker resurrected connection'; exception when serialization_failure then null; end;
  begin
    perform public.drive_backend('connect','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002',jsonb_build_object('attempt_id','60000000-0000-4000-8000-000000000001','account_id','google-a','refresh_cipher','v1.fixture.refresh','access_cipher','v1.fixture.access','expires_at',now()+interval '1 hour','scopes',jsonb_build_array('https://www.googleapis.com/auth/drive.metadata.readonly')));
    raise exception 'FAIL: late OAuth callback resurrected disconnected connection';
  exception when serialization_failure then null; end;
end $$;
reset role;
do $$ begin
  if exists(select 1 from public.materials where available) or (select position_seconds from public.material_progress)<>30 then raise exception 'FAIL: absence handling lost progress'; end if;
end $$;
set local role anon;
do $$ begin begin perform public.drive_backend('read','00000000-0000-4000-8000-000000000001'); raise exception 'FAIL: anonymous backend'; exception when insufficient_privilege then null; end; end $$;
reset role;
rollback;
select 'PASS: private Drive tokens, catalog isolation, leases and atomic import' as result;
