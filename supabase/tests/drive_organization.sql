-- Synthetic fixtures in a rolled-back transaction; never production seed.
begin;
insert into auth.users(id,email) values('00000000-0000-4000-8000-000000000011','organization-a@example.invalid'),('00000000-0000-4000-8000-000000000012','organization-b@example.invalid');
insert into private.drive_connections(user_id,connection_id,google_permission_id,encrypted_refresh_token,encrypted_access_token,access_expires_at,scopes,root_folder_id,run_id,sync_status)
values('00000000-0000-4000-8000-000000000011','10000000-0000-4000-8000-000000000011','fixture','v1.fixture','v1.fixture',now()+interval '1 hour',array['https://www.googleapis.com/auth/drive.metadata.readonly'],'fixture_root_001','20000000-0000-4000-8000-000000000011','ready');
insert into public.drive_catalog(user_id,drive_file_id,root_folder_id,title,url,mime_type,folder_path,last_seen_run) values
('00000000-0000-4000-8000-000000000011','fixture_video_001','fixture_root_001','Aula real','https://drive.google.com/open?id=fixture_video_001','video/mp4','Curso/Português','20000000-0000-4000-8000-000000000011'),
('00000000-0000-4000-8000-000000000011','fixture_trail_001','fixture_root_001','Trilha 00.pdf','https://drive.google.com/open?id=fixture_trail_001','application/pdf','Curso/Trilhas','20000000-0000-4000-8000-000000000011'),
('00000000-0000-4000-8000-000000000012','fixture_foreign_001','fixture_root_001','Outra conta','https://drive.google.com/open?id=fixture_foreign_001','video/mp4','Outro','20000000-0000-4000-8000-000000000012');
set local role service_role;
select public.save_drive_analysis('00000000-0000-4000-8000-000000000011','10000000-0000-4000-8000-000000000011','20000000-0000-4000-8000-000000000011','fixture_trail_001','[]',null);
do $$ begin
  begin perform public.save_drive_analysis('00000000-0000-4000-8000-000000000011','10000000-0000-4000-8000-000000000099','20000000-0000-4000-8000-000000000011','fixture_trail_001','[]',null); raise exception 'FAIL: stale analysis committed'; exception when serialization_failure then null; end;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',true);
do $$ begin
  if (select count(*) from public.drive_documents)<>1 then raise exception 'FAIL: own analysis inaccessible'; end if;
  begin perform public.save_drive_analysis('00000000-0000-4000-8000-000000000011','10000000-0000-4000-8000-000000000011','20000000-0000-4000-8000-000000000011','fixture_trail_001','[]',null); raise exception 'FAIL: user writes trusted analysis'; exception when insufficient_privilege then null; end;
end $$;
select public.apply_drive_organization('fixture_root_001','20000000-0000-4000-8000-000000000011','[{"subject_id":"40000000-0000-4000-8000-000000000011","subject_name":"Português","topic_id":"50000000-0000-4000-8000-000000000011","topic_title":"Aula real","sort_order":0,"drive_file_id":"fixture_video_001","is_primary":true,"course_kind":"regular","source_ref":{"type":"drive_auto","rootId":"fixture_root_001","active":true,"kind":"theory","trailOrder":null,"barrier":null,"instruction":null,"sourceTitle":null,"sourceUrl":null}}]');
reset role;
insert into public.material_progress(user_id,material_id,position_seconds) select user_id,id,70 from public.materials where drive_file_id='fixture_video_001';
set local role authenticated;
select public.apply_drive_organization('fixture_root_001','20000000-0000-4000-8000-000000000011','[{"subject_id":"40000000-0000-4000-8000-000000000011","subject_name":"Português","topic_id":"50000000-0000-4000-8000-000000000011","topic_title":"Aula real","sort_order":0,"drive_file_id":"fixture_video_001","is_primary":true,"course_kind":"regular","source_ref":{"type":"drive_auto","rootId":"fixture_root_001","active":true,"kind":"theory","trailOrder":null,"barrier":null,"instruction":null,"sourceTitle":null,"sourceUrl":null}}]');
do $$ begin
  if (select count(*) from public.materials)<>1 or (select position_seconds from public.material_progress)<>70 then raise exception 'FAIL: reorganization lost progress or duplicated material'; end if;
  begin perform public.apply_drive_organization('fixture_root_001','20000000-0000-4000-8000-000000000011','[{"subject_id":"40000000-0000-4000-8000-000000000011","subject_name":"Português","topic_id":"50000000-0000-4000-8000-000000000099","topic_title":"Foreign","sort_order":0,"drive_file_id":"fixture_foreign_001","is_primary":true,"course_kind":"regular","source_ref":{"type":"drive_auto","rootId":"fixture_root_001"}}]'); raise exception 'FAIL: foreign source imported'; exception when insufficient_privilege then null; end;
  if not (select drive_auto_active from public.topics limit 1) then raise exception 'FAIL: failed batch deactivated prior organization'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000012',true);
do $$ begin
  if exists(select 1 from public.drive_documents) then raise exception 'FAIL: another account reads analysis'; end if;
  begin perform public.apply_drive_organization('fixture_root_001','20000000-0000-4000-8000-000000000011','[]'); raise exception 'FAIL: another account organizes root'; exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
select 'PASS: Drive organization, analysis CAS, ownership and progress' as result;
