-- Execute only in local/disposable Supabase test database after migrations 001 and 002.
-- Fixtures are rolled back; never run as production seed.
begin;
insert into auth.users(id,email) values
  ('00000000-0000-4000-8000-000000000001','setup-a@example.invalid'),
  ('00000000-0000-4000-8000-000000000002','setup-b@example.invalid');
insert into public.subjects(id,user_id,name) values
  ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','Fixture A'),
  ('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002','Fixture B');
insert into public.topics(id,user_id,subject_id,title) values
  ('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Topic A'),
  ('20000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','Topic B');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);

do $$ declare affected integer; today date := (now() at time zone 'America/Sao_Paulo')::date; begin
  if (select count(*) from public.subjects) <> 1 or (select count(*) from public.topics) <> 1 then raise exception 'FAIL: own catalog visibility'; end if;
  update public.subjects set name = 'Attack' where id = '10000000-0000-4000-8000-000000000002';
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'FAIL: foreign update'; end if;
  begin
    insert into public.topics(user_id,subject_id,title) values(auth.uid(),'10000000-0000-4000-8000-000000000002','Attack');
    raise exception 'FAIL: cross-account subject accepted';
  exception when foreign_key_violation then null; end;
  perform public.save_study_preferences('Pessoa','America/Sao_Paulo',25,0,array[0,60,90,90,90,90,0],'custom',0,today);
  if (select count(*) from public.availability) <> 7 or (select minutes from public.availability_overrides where local_date = today) <> 0 then raise exception 'FAIL: weekly/rest override'; end if;
  begin
    perform public.save_study_preferences('Mutated','America/Sao_Paulo',25,5,array[0,60,90,90,90,90,0],'custom',30,today-1);
    raise exception 'FAIL: stale day accepted';
  exception when invalid_datetime_format then null; end;
  if (select display_name from public.profiles) <> 'Pessoa' then raise exception 'FAIL: profile rollback'; end if;
  begin
    perform public.save_study_preferences('Pessoa','America/Sao_Paulo',25,5,array[0,60],'weekly',null,today);
    raise exception 'FAIL: incomplete week';
  exception when check_violation then null; end;
  perform public.save_study_preferences('Pessoa','America/Sao_Paulo',25,5,array[0,60,90,90,90,90,0],'weekly',null,today);
  if exists(select 1 from public.availability_overrides where local_date = today) then raise exception 'FAIL: override not cleared'; end if;
end $$;

select public.save_manual_material('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Material A','https://example.invalid/a',null,0,true,true,'outro','');
select public.save_manual_material('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','Material B','https://example.invalid/b',30,1,true,true,'regular','');
do $$ begin
  if (select count(*) from public.topic_materials where is_primary) <> 1 or not exists(select 1 from public.topic_materials where material_id='30000000-0000-4000-8000-000000000002' and is_primary) then raise exception 'FAIL: primary replacement'; end if;
  if (select duration_seconds from public.materials where id='30000000-0000-4000-8000-000000000002') <> 1800 then raise exception 'FAIL: duration conversion'; end if;
  begin
    update public.topic_materials set is_primary=true where material_id='30000000-0000-4000-8000-000000000001';
    raise exception 'FAIL: duplicate primary';
  exception when unique_violation then null; end;
  begin
    perform public.save_manual_material_batch('20000000-0000-4000-8000-000000000001','[
      {"id":"30000000-0000-4000-8000-000000000003","title":"First","url":"https://example.invalid/first","duration_minutes":null,"sort_order":2,"is_primary":true,"available":true,"course_kind":"outro","teacher":""},
      {"id":"30000000-0000-4000-8000-000000000004","title":"Invalid","url":"javascript:alert(1)","duration_minutes":null,"sort_order":3,"is_primary":false,"available":true,"course_kind":"outro","teacher":""}
    ]'::jsonb);
    raise exception 'FAIL: unsafe batch accepted';
  exception when check_violation then null; end;
  if exists(select 1 from public.materials where id='30000000-0000-4000-8000-000000000003') then raise exception 'FAIL: partial batch persisted'; end if;
  if not exists(select 1 from public.topic_materials where material_id='30000000-0000-4000-8000-000000000002' and is_primary) then raise exception 'FAIL: primary lost on rollback'; end if;
  perform public.save_manual_material('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','Material B','https://example.invalid/b',30,1,true,false,'regular','');
  if exists(select 1 from public.topic_materials where material_id='30000000-0000-4000-8000-000000000002' and is_primary) then raise exception 'FAIL: unavailable primary'; end if;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$ declare affected integer; begin
  if (select count(*) from public.materials) <> 0 or (select count(*) from public.availability) <> 0 or (select count(*) from public.topic_materials) <> 0 then raise exception 'FAIL: foreign read'; end if;
  begin
    perform public.save_manual_material('30000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000001','Attack','https://example.invalid',null,0,true,true,'outro','');
    raise exception 'FAIL: foreign topic RPC';
  exception when insufficient_privilege then null; end;
  begin
    perform public.save_manual_material('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','Attack','https://example.invalid',null,0,true,true,'outro','');
    raise exception 'FAIL: foreign material takeover';
  exception when insufficient_privilege then null; end;
  delete from public.materials where id='30000000-0000-4000-8000-000000000001';
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'FAIL: foreign delete'; end if;
end $$;
reset role;
set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$ begin
  begin perform * from public.subjects; raise exception 'FAIL: anonymous read'; exception when insufficient_privilege then null; end;
  begin perform public.save_manual_material_batch('20000000-0000-4000-8000-000000000001','[]'::jsonb); raise exception 'FAIL: anonymous RPC'; exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
select 'PASS: study setup, ownership and atomic writes' as result;
