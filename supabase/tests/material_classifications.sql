-- Synthetic test data, rolled back. Never a production seed.
begin;
insert into auth.users(id,email) values ('00000000-0000-4000-8000-000000000081','ai-a@example.invalid'),('00000000-0000-4000-8000-000000000082','ai-b@example.invalid');
insert into public.drive_catalog(user_id,drive_file_id,root_folder_id,title,url,mime_type,folder_path,last_seen_run) values
('00000000-0000-4000-8000-000000000081','fixture_ai_file01','fixture_ai_root','Aula 00','https://drive.google.com/open?id=fixture_ai_file01','video/mp4','Curso/Português','10000000-0000-4000-8000-000000000081');
insert into private.drive_connections(user_id,connection_id,google_permission_id,encrypted_refresh_token,encrypted_access_token,access_expires_at,scopes,root_folder_id,run_id,sync_status)
values('00000000-0000-4000-8000-000000000081','10000000-0000-4000-8000-000000000081','fixture','v1.fixture','v1.fixture',now()+interval '1 hour',array['https://www.googleapis.com/auth/drive.metadata.readonly','https://www.googleapis.com/auth/drive.readonly'],'fixture_ai_root','10000000-0000-4000-8000-000000000081','ready');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000081',true);
do $$ begin
  begin perform public.save_material_classification('00000000-0000-4000-8000-000000000081','10000000-0000-4000-8000-000000000081','10000000-0000-4000-8000-000000000081','fixture_ai_file01','fixture_ai_root',null,repeat('a',64),'model','digest','v1','{}',null,'ollama'); raise exception 'FAIL: user bypassed trusted boundary'; exception when insufficient_privilege then null; end;
end $$;
set local role service_role;
select public.save_material_classification('00000000-0000-4000-8000-000000000081','10000000-0000-4000-8000-000000000081','10000000-0000-4000-8000-000000000081','fixture_ai_file01','fixture_ai_root',null,repeat('a',64),'qwen3:8b','digest','v1','{"fileId":"fixture_ai_file01","category":"theory_video"}',null,'ollama');
set local role authenticated;
select public.review_material_classification('fixture_ai_file01',repeat('a',64),'approved','{"fileId":"fixture_ai_file01","category":"theory_video","topic":"Ortografia"}');
set local role service_role;
select public.save_material_classification('00000000-0000-4000-8000-000000000081','10000000-0000-4000-8000-000000000081','10000000-0000-4000-8000-000000000081','fixture_ai_file01','fixture_ai_root',null,repeat('c',64),'new-model','new-digest','v2','{"fileId":"fixture_ai_file01","category":"theory_video"}',null,'ollama');
do $$ begin
  begin perform public.save_material_classification('00000000-0000-4000-8000-000000000081','10000000-0000-4000-8000-000000000081','10000000-0000-4000-8000-000000000099','fixture_ai_file01','fixture_ai_root',null,repeat('a',64),'model','digest','v1','{}',null,'ollama'); raise exception 'FAIL: stale run accepted'; exception when serialization_failure then null; end;
end $$;
set local role authenticated;
do $$ begin
  if (select review_status from public.material_classifications)<>'approved' or (select reviewed->>'topic' from public.material_classifications)<>'Ortografia' then raise exception 'FAIL: retry destroyed manual review'; end if;
  begin insert into public.material_classifications(user_id,drive_file_id,root_folder_id,input_hash,model,model_digest,prompt_version,origin) values(auth.uid(),'invented','fixture_ai_root',repeat('a',64),'model','digest','v1','rules'); raise exception 'FAIL: direct write allowed'; exception when insufficient_privilege then null; end;
  begin perform public.review_material_classification('fixture_ai_file01',repeat('a',64),'approved','{"fileId":"fixture_ai_file01"}'); raise exception 'FAIL: stale review accepted'; exception when serialization_failure then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000082',true);
do $$ begin
  if exists(select 1 from public.material_classifications) then raise exception 'FAIL: foreign analysis visible'; end if;
  begin perform public.review_material_classification('fixture_ai_file01',repeat('c',64),'approved','{"fileId":"fixture_ai_file01"}'); raise exception 'FAIL: foreign review accepted'; exception when insufficient_privilege then null; end;
end $$;
reset role;
update public.drive_catalog set modified_at='2026-11-29' where drive_file_id='fixture_ai_file01';
set local role service_role;
select public.save_material_classification('00000000-0000-4000-8000-000000000081','10000000-0000-4000-8000-000000000081','10000000-0000-4000-8000-000000000081','fixture_ai_file01','fixture_ai_root','2026-11-29',repeat('b',64),'model','digest','v2','{"fileId":"fixture_ai_file01"}',null,'ollama');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000081',true);
do $$ begin if (select review_status from public.material_classifications)<>'suggested' then raise exception 'FAIL: changed source retains approval'; end if; end $$;
set local role anon;
do $$ begin
  begin perform public.save_material_classification('00000000-0000-4000-8000-000000000081','10000000-0000-4000-8000-000000000081','10000000-0000-4000-8000-000000000081','fixture_ai_file01','fixture_ai_root',null,repeat('a',64),'model','digest','v1','{}',null,'ollama'); raise exception 'FAIL: anon writes analysis'; exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
select 'PASS: classification ownership, stale sources, review and retry' as result;
