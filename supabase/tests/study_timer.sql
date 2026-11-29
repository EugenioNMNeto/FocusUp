-- Disposable test database only. All identities and timing fixtures are rolled back.
begin;
insert into auth.users(id,email) values('00000000-0000-4000-8000-000000000001','timer-a@example.invalid'),('00000000-0000-4000-8000-000000000002','timer-b@example.invalid');
insert into public.availability(user_id,weekday,minutes) select '00000000-0000-4000-8000-000000000001',n,1440 from generate_series(0,6) n;
insert into public.subjects(id,user_id,name) values
 ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','Fixture A'),
 ('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','Fixture B'),
 ('10000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000002','Fixture C');
insert into public.topics(id,user_id,subject_id,title) values
 ('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','A'),
 ('20000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','B'),
 ('20000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','C');
insert into public.materials(id,user_id,title,url,duration_seconds) values
 ('30000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','A','https://example.invalid/a',600),
 ('30000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','B','https://example.invalid/b',null),
 ('30000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000002','C','https://example.invalid/c',null);
insert into public.topic_materials(user_id,topic_id,material_id,is_primary) values
 ('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',true),
 ('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002',true),
 ('00000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000003',true);
insert into public.topic_prerequisites values('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$ begin
  perform public.get_study_runtime(); perform public.get_study_runtime();
  if exists(select 1 from public.study_weight_snapshots) then raise exception 'FAIL: viewing changed cycle'; end if;
  begin
    perform public.mutate_study_session('50000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','start','20000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000003','theory',300);
    raise exception 'FAIL: cross-account material';
  exception when insufficient_privilege then null; end;
  begin
    perform public.mutate_study_session('50000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','start','20000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','theory',300);
    raise exception 'FAIL: unmet prerequisite';
  exception when insufficient_privilege then null; end;
end $$;
select public.mutate_study_session('50000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','start','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','theory',300);
select public.mutate_study_session('50000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','start','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','theory',300);
do $$ begin
  if (select count(*) from public.session_events)<>1 or (select count(*) from public.study_sessions)<>1 then raise exception 'FAIL: duplicate start'; end if;
  if exists(select 1 from public.subjects where cycle_deficit<>0) then raise exception 'FAIL: credit before finish'; end if;
  begin
    perform public.mutate_study_session('50000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000002','start','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','theory',300);
    raise exception 'FAIL: two active sessions';
  exception when object_not_in_prerequisite_state then null; end;
  begin update public.study_sessions set focused_seconds=200; raise exception 'FAIL: client time write'; exception when insufficient_privilege then null; end;
  begin update public.subjects set cycle_deficit=999; raise exception 'FAIL: client credit write'; exception when insufficient_privilege then null; end;
end $$;
reset role;
-- Simulate an expired block without sleeping; only test-owner may write this fixture.
update public.study_sessions set last_transition_at=clock_timestamp()-interval '10 minutes',segment_until=clock_timestamp()-interval '5 minutes';
set local role authenticated;
select public.mutate_study_session(p_request_id=>'50000000-0000-4000-8000-000000000003',p_session_id=>'40000000-0000-4000-8000-000000000001',p_command=>'pause',p_expected_version=>1);
select public.mutate_study_session(p_request_id=>'50000000-0000-4000-8000-000000000003',p_session_id=>'40000000-0000-4000-8000-000000000001',p_command=>'pause',p_expected_version=>1);
do $$ begin
  if (select focused_seconds from public.study_sessions)<>300 or (select version from public.study_sessions)<>2 then raise exception 'FAIL: expired block or retry'; end if;
  if exists(select 1 from public.material_progress) or exists(select 1 from public.topics where state='studied') then raise exception 'FAIL: timer inferred completion'; end if;
  begin
    perform public.mutate_study_session(p_request_id=>'50000000-0000-4000-8000-000000000004',p_session_id=>'40000000-0000-4000-8000-000000000001',p_command=>'resume',p_expected_version=>1);
    raise exception 'FAIL: stale version';
  exception when serialization_failure then null; end;
  begin
    perform public.mutate_study_session(p_request_id=>'50000000-0000-4000-8000-000000000004',p_session_id=>'40000000-0000-4000-8000-000000000001',p_command=>'resume',p_expected_version=>2);
    raise exception 'FAIL: focus after deadline without extension';
  exception when check_violation then null; end;
end $$;
select public.mutate_study_session(p_request_id=>'50000000-0000-4000-8000-000000000005',p_session_id=>'40000000-0000-4000-8000-000000000001',p_command=>'extend',p_expected_version=>2,p_extra_seconds=>300);
reset role;
update public.study_sessions set last_transition_at=clock_timestamp()-interval '2 minutes',segment_until=clock_timestamp()+interval '3 minutes';
set local role authenticated;
select public.mutate_study_session(p_request_id=>'50000000-0000-4000-8000-000000000006',p_session_id=>'40000000-0000-4000-8000-000000000001',p_command=>'finish',p_expected_version=>3,p_position_seconds=>60);
select public.mutate_study_session(p_request_id=>'50000000-0000-4000-8000-000000000006',p_session_id=>'40000000-0000-4000-8000-000000000001',p_command=>'finish',p_expected_version=>3,p_position_seconds=>60);
do $$ begin
  if (select focused_seconds from public.study_sessions)<>420 or (select status from public.study_sessions)<>'completed' then raise exception 'FAIL: focus accounting'; end if;
  if (select position_seconds from public.material_progress)<>60 or (select completed_at from public.material_progress) is not null then raise exception 'FAIL: manual position'; end if;
  if (select topic_id from public.study_cycle_state)<>'20000000-0000-4000-8000-000000000001' then raise exception 'FAIL: partial cursor lost'; end if;
  begin
    perform public.mutate_study_session(p_request_id=>'50000000-0000-4000-8000-000000000007',p_session_id=>'40000000-0000-4000-8000-000000000001',p_command=>'finish',p_expected_version=>4);
    raise exception 'FAIL: completed session reopened';
  exception when object_not_in_prerequisite_state then null; end;
end $$;
select public.mutate_study_session('50000000-0000-4000-8000-000000000008','40000000-0000-4000-8000-000000000002','start','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','theory',300);
select public.mutate_study_session(p_request_id=>'50000000-0000-4000-8000-000000000009',p_session_id=>'40000000-0000-4000-8000-000000000002',p_command=>'finish',p_expected_version=>1,p_topic_studied=>true);
select public.mutate_study_session('50000000-0000-4000-8000-000000000010','40000000-0000-4000-8000-000000000003','start','20000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','theory',300);
select public.mutate_study_session(p_request_id=>'50000000-0000-4000-8000-000000000011',p_session_id=>'40000000-0000-4000-8000-000000000003',p_command=>'finish',p_expected_version=>1,p_material_completed=>true);
do $$ begin
  if exists(select 1 from public.topics where id='20000000-0000-4000-8000-000000000002' and state='studied') then raise exception 'FAIL: material completion inferred topic mastery'; end if;
end $$;
select public.mutate_study_session('50000000-0000-4000-8000-000000000020','40000000-0000-4000-8000-000000000004','start','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','questions',300);
update public.availability set minutes=0;
select public.mutate_study_session(p_request_id=>'50000000-0000-4000-8000-000000000021',p_session_id=>'40000000-0000-4000-8000-000000000004',p_command=>'extend',p_expected_version=>1,p_extra_seconds=>60,p_allow_overtime=>true);
select public.mutate_study_session(p_request_id=>'50000000-0000-4000-8000-000000000022',p_session_id=>'40000000-0000-4000-8000-000000000004',p_command=>'pause',p_expected_version=>2);
select public.mutate_study_session(p_request_id=>'50000000-0000-4000-8000-000000000023',p_session_id=>'40000000-0000-4000-8000-000000000004',p_command=>'resume',p_expected_version=>3);
select public.mutate_study_session(p_request_id=>'50000000-0000-4000-8000-000000000024',p_session_id=>'40000000-0000-4000-8000-000000000004',p_command=>'finish',p_expected_version=>4);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$ begin
  if exists(select 1 from public.study_sessions) or exists(select 1 from public.session_events) or exists(select 1 from public.material_progress) then raise exception 'FAIL: foreign session read'; end if;
  begin
    perform public.mutate_study_session(p_request_id=>'50000000-0000-4000-8000-000000000012',p_session_id=>'40000000-0000-4000-8000-000000000001',p_command=>'finish',p_expected_version=>4);
    raise exception 'FAIL: foreign session mutation';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ declare before_a integer; before_b integer; after_a integer; after_b integer; begin
  before_a:=public.study_seconds_for_day('00000000-0000-4000-8000-000000000001','2026-11-28','America/Sao_Paulo',clock_timestamp());
  before_b:=public.study_seconds_for_day('00000000-0000-4000-8000-000000000001','2026-11-29','America/Sao_Paulo',clock_timestamp());
  insert into public.session_events(user_id,session_id,request_id,kind,occurred_at,interval_started_at,interval_ended_at,interval_kind,payload)
    values('00000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000013','finish',now(),'2026-11-28 23:59:00-03','2026-11-29 00:01:00-03','focus','{}');
  after_a:=public.study_seconds_for_day('00000000-0000-4000-8000-000000000001','2026-11-28','America/Sao_Paulo',clock_timestamp());
  after_b:=public.study_seconds_for_day('00000000-0000-4000-8000-000000000001','2026-11-29','America/Sao_Paulo',clock_timestamp());
  if after_a-before_a<>60 or after_b-before_b<>60 then raise exception 'FAIL: local midnight split'; end if;
  insert into public.session_events(user_id,session_id,request_id,kind,occurred_at,interval_started_at,interval_ended_at,interval_kind,payload)
    values('00000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000030','finish',now(),'2026-03-08 05:00:00Z','2026-03-09 04:00:00Z','focus','{}');
  if public.study_seconds_for_day('00000000-0000-4000-8000-000000000001','2026-03-08','America/New_York',clock_timestamp())<>82800 then raise exception 'FAIL: DST day should contain 23 hours'; end if;
  begin update public.study_sessions set version=999 where id='40000000-0000-4000-8000-000000000001'; raise exception 'FAIL: immutable session'; exception when object_not_in_prerequisite_state then null; end;
end $$;
set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$ begin
  begin perform public.get_study_runtime(); raise exception 'FAIL: anonymous runtime'; exception when insufficient_privilege then null; end;
  begin perform * from public.study_sessions; raise exception 'FAIL: anonymous sessions'; exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
select 'PASS: timer, idempotency, ownership and server clock' as result;
