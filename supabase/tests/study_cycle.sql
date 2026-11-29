begin;
insert into auth.users(id,email) values('00000000-0000-4000-8000-000000000001','cycle@example.invalid');
insert into public.availability(user_id,weekday,minutes) select '00000000-0000-4000-8000-000000000001',n,90 from generate_series(0,6) n;
insert into public.subjects(id,user_id,name,base_weight) values
 ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','A',10),
 ('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','B',1);
insert into public.topics(id,user_id,subject_id,title) values
 ('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','A'),
 ('20000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','B');
insert into public.materials(id,user_id,title,url) values
 ('30000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','A','https://example.invalid/a'),
 ('30000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','B','https://example.invalid/b');
insert into public.topic_materials(user_id,topic_id,material_id) values
 ('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001'),
 ('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select public.mutate_study_session('50000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','start','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','theory',300);
reset role;
update public.study_sessions set last_transition_at=clock_timestamp()-interval '10 minutes',segment_until=clock_timestamp()-interval '5 minutes';
set local role authenticated;
select public.mutate_study_session(p_request_id=>'50000000-0000-4000-8000-000000000002',p_session_id=>'40000000-0000-4000-8000-000000000001',p_command=>'finish',p_expected_version=>1);
select public.mutate_study_session(p_request_id=>'50000000-0000-4000-8000-000000000002',p_session_id=>'40000000-0000-4000-8000-000000000001',p_command=>'finish',p_expected_version=>1);
do $$ declare before_weights jsonb; begin
  if abs((select cycle_deficit from public.subjects where name='A')-(-5.0/11))>0.000001 then raise exception 'FAIL: chosen deficit or duplicated credit'; end if;
  if abs((select cycle_deficit from public.subjects where name='B')-(5.0/11))>0.000001 then raise exception 'FAIL: weighted accrual'; end if;
  if (select effective_weight from public.study_weight_snapshots where subject_id='10000000-0000-4000-8000-000000000001')<>12.5 then raise exception 'FAIL: weekly weight changed after study'; end if;
  select weights into before_weights from public.study_sessions;
  update public.subjects set base_weight=20 where name='A';
  if exists(select 1 from public.study_weight_snapshots) then raise exception 'FAIL: explicit edit did not invalidate weights'; end if;
  if (select weights from public.study_sessions)<>before_weights then raise exception 'FAIL: completed session fractions changed'; end if;
  begin
    perform public.mutate_study_session('50000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000001','pause');
    raise exception 'FAIL: idempotency key accepted different payload';
  exception when check_violation then null; end;
end $$;
reset role;
rollback;
select 'PASS: persisted weighted cycle and snapshot invalidation' as result;
