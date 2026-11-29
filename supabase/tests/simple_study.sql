begin;
insert into auth.users(id,email) values('00000000-0000-4000-8000-000000000041','simple-a@example.invalid'),('00000000-0000-4000-8000-000000000042','simple-b@example.invalid');
insert into public.subjects(id,user_id,name) values('40000000-0000-4000-8000-000000000041','00000000-0000-4000-8000-000000000041','Fixture');
insert into public.topics(id,user_id,subject_id,title) values('50000000-0000-4000-8000-000000000041','00000000-0000-4000-8000-000000000041','40000000-0000-4000-8000-000000000041','Assunto fixture');
insert into public.materials(id,user_id,title,url) values('60000000-0000-4000-8000-000000000041','00000000-0000-4000-8000-000000000041','Parte fixture','https://example.invalid');
insert into public.topic_materials(user_id,topic_id,material_id,is_primary) values('00000000-0000-4000-8000-000000000041','50000000-0000-4000-8000-000000000041','60000000-0000-4000-8000-000000000041',true);
insert into public.study_sessions(id,user_id,subject_id,topic_id,material_id,kind,planned_seconds,break_seconds,status,started_at,local_date,last_transition_at,segment_until,weights)
values('70000000-0000-4000-8000-000000000041','00000000-0000-4000-8000-000000000041','40000000-0000-4000-8000-000000000041','50000000-0000-4000-8000-000000000041','60000000-0000-4000-8000-000000000041','theory',60,300,'running',now(),current_date,now(),now()+interval '60 seconds','{}');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000041',true);
select public.record_question_results('70000000-0000-4000-8000-000000000041','80000000-0000-4000-8000-000000000041',3,2);
select public.record_question_results('70000000-0000-4000-8000-000000000041','80000000-0000-4000-8000-000000000041',3,2);
do $$ begin
 if (select count(*) from public.question_logs)<>1 then raise exception 'FAIL: duplicate results'; end if;
 begin perform public.record_question_results('70000000-0000-4000-8000-000000000041','80000000-0000-4000-8000-000000000041',4,2); raise exception 'FAIL: changed retry'; exception when serialization_failure then null; end;
 begin perform public.record_question_results('70000000-0000-4000-8000-000000000041',gen_random_uuid(),0,0); raise exception 'FAIL: empty results'; exception when check_violation then null; end;
end $$;
select public.mutate_study_session('90000000-0000-4000-8000-000000000041','70000000-0000-4000-8000-000000000041','finish',p_expected_version=>1,p_material_completed=>true);
select public.mutate_study_session('90000000-0000-4000-8000-000000000041','70000000-0000-4000-8000-000000000041','finish',p_expected_version=>1,p_material_completed=>true);
do $$ begin
 if (select count(*) from public.study_activity_completions)<>1 then raise exception 'FAIL: activity completion missing/duplicated'; end if;
 if (select state from public.topics limit 1)='studied' then raise exception 'FAIL: subject completed prematurely'; end if;
 begin insert into public.study_activity_completions(user_id,topic_id,material_id) values(auth.uid(),'50000000-0000-4000-8000-000000000041','60000000-0000-4000-8000-000000000041'); raise exception 'FAIL: direct completion'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000042',true);
do $$ begin
 if exists(select 1 from public.question_logs) or exists(select 1 from public.study_activity_completions) then raise exception 'FAIL: leaked results'; end if;
 begin perform public.record_question_results('70000000-0000-4000-8000-000000000041',gen_random_uuid(),1,0); raise exception 'FAIL: foreign session'; exception when insufficient_privilege then null; end;
end $$;
reset role;
-- A compact group preserves old explicit completion, leaves the next part
-- pending, survives reimport, and settles an exhausted discipline without XP/time.
insert into private.drive_connections(user_id,connection_id,google_permission_id,encrypted_refresh_token,encrypted_access_token,access_expires_at,scopes,root_folder_id,run_id,sync_status)
values('00000000-0000-4000-8000-000000000041','10000000-0000-4000-8000-000000000041','fixture','v1.fixture','v1.fixture',now()+interval '1 hour',array['https://www.googleapis.com/auth/drive.metadata.readonly'],'fixture_simple_root','20000000-0000-4000-8000-000000000041','ready');
insert into public.drive_catalog(user_id,drive_file_id,root_folder_id,title,url,mime_type,folder_path,last_seen_run)
select '00000000-0000-4000-8000-000000000041','fixture_simple_part_'||n,'fixture_simple_root','Parte '||n,'https://drive.google.com/open?id=fixture_simple_part_'||n,'video/mp4','Curso/Aula 00','20000000-0000-4000-8000-000000000041' from generate_series(1,2) n;
update public.materials set drive_file_id='fixture_simple_part_1' where id='60000000-0000-4000-8000-000000000041';
update public.topics set drive_auto_root='fixture_simple_root',state='studied' where id='50000000-0000-4000-8000-000000000041';
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000041',true);
do $$ declare items jsonb; begin
 items:='[{"subject_id":"40000000-0000-4000-8000-000000000041","subject_name":"Fixture","topic_id":"50000000-0000-4000-8000-000000000043","topic_title":"Assunto agrupado","sort_order":0,"course_kind":"regular","files":[{"drive_file_id":"fixture_simple_part_1","is_primary":true},{"drive_file_id":"fixture_simple_part_2","is_primary":false}],"source_ref":{"type":"drive_auto","rootId":"fixture_simple_root","active":true,"kind":"theory","activityFileIds":["fixture_simple_part_1","fixture_simple_part_2"],"previousActivities":[{"topicId":"50000000-0000-4000-8000-000000000041","fileId":"fixture_simple_part_1"}]}}]';
 perform public.apply_drive_organization('fixture_simple_root','20000000-0000-4000-8000-000000000041',items);
 perform public.apply_drive_organization('fixture_simple_root','20000000-0000-4000-8000-000000000041',items);
 if (select count(*) from public.study_activity_completions where topic_id='50000000-0000-4000-8000-000000000043')<>1 then raise exception 'FAIL: old completion lost/duplicated'; end if;
 if (select state from public.topics where id='50000000-0000-4000-8000-000000000043')='studied' then raise exception 'FAIL: new part skipped'; end if;
 if (select count(*) from public.materials)<>2 then raise exception 'FAIL: duplicated material'; end if;
end $$;
reset role;
insert into public.availability(user_id,weekday,minutes) values('00000000-0000-4000-8000-000000000041',extract(dow from now() at time zone 'America/Sao_Paulo')::integer,60);
set local role authenticated;
select public.mutate_study_session('90000000-0000-4000-8000-000000000045','70000000-0000-4000-8000-000000000045','start','50000000-0000-4000-8000-000000000043','60000000-0000-4000-8000-000000000041','theory',60);
select public.mutate_study_session('90000000-0000-4000-8000-000000000046','70000000-0000-4000-8000-000000000045','finish',p_expected_version=>1,p_material_completed=>true,p_topic_studied=>true);
do $$ begin
 if (select state from public.topics where id='50000000-0000-4000-8000-000000000043')='studied' then raise exception 'FAIL: unfinished continuation marked studied'; end if;
end $$;
select public.mutate_study_session('90000000-0000-4000-8000-000000000047','70000000-0000-4000-8000-000000000047','start','50000000-0000-4000-8000-000000000043',(select id from public.materials where drive_file_id='fixture_simple_part_2'),'theory',60);
select public.mutate_study_session('90000000-0000-4000-8000-000000000048','70000000-0000-4000-8000-000000000047','finish',p_expected_version=>1,p_material_completed=>true,p_topic_studied=>true);
do $$ begin
 if (select state from public.topics where id='50000000-0000-4000-8000-000000000043')<>'studied' then raise exception 'FAIL: last continuation did not finish subject'; end if;
end $$;
reset role;
insert into public.subjects(id,user_id,name) values('40000000-0000-4000-8000-000000000044','00000000-0000-4000-8000-000000000041','Próxima fixture');
insert into public.topics(id,user_id,subject_id,title) values('50000000-0000-4000-8000-000000000044','00000000-0000-4000-8000-000000000041','40000000-0000-4000-8000-000000000044','Próximo assunto');
update public.topics set state='studied' where id='50000000-0000-4000-8000-000000000043';
insert into public.study_circuits(user_id,slots,focused_seconds) values('00000000-0000-4000-8000-000000000041','[{"subjectId":"40000000-0000-4000-8000-000000000041","seconds":900},{"subjectId":"40000000-0000-4000-8000-000000000044","seconds":900}]',123);
set local role authenticated;
select public.settle_finished_circuit();
do $$ begin
 if (select position from public.study_circuits)<>1 or (select focused_seconds from public.study_circuits)<>0 then raise exception 'FAIL: finished subject stranded circuit'; end if;
 if (select focused_seconds from public.study_sessions limit 1)<>0 then raise exception 'FAIL: fake focus'; end if;
end $$;
reset role;
rollback;
select 'PASS: simple study ownership, questions and activity persistence' as result;
