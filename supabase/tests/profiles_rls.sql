-- Run only in a disposable local/test Supabase database as postgres:
-- psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/profiles_rls.sql
-- Test identities exist only inside this rolled-back transaction, not production seed.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'focusup-a@example.invalid'),
  ('00000000-0000-4000-8000-000000000002', 'focusup-b@example.invalid');

do $$ begin
  if (select count(*) from public.profiles where user_id in (
    '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002'
  )) <> 2 then raise exception 'FAIL: automatic provisioning'; end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

do $$ declare changed integer; begin
  if (select count(*) from public.profiles) <> 1 then raise exception 'FAIL: account A isolation'; end if;
  update public.profiles set display_name = 'Perfil A' where user_id = auth.uid();
  if not exists (select 1 from public.profiles where display_name = 'Perfil A') then raise exception 'FAIL: own update'; end if;
  update public.profiles set display_name = 'Intrusion' where user_id = '00000000-0000-4000-8000-000000000002';
  get diagnostics changed = row_count;
  if changed <> 0 then raise exception 'FAIL: foreign update'; end if;
  delete from public.profiles where user_id = '00000000-0000-4000-8000-000000000002';
  get diagnostics changed = row_count;
  if changed <> 0 then raise exception 'FAIL: foreign delete'; end if;
  begin
    update public.profiles set user_id = '00000000-0000-4000-8000-000000000002' where user_id = auth.uid();
    raise exception 'FAIL: ownership change accepted';
  exception when check_violation or insufficient_privilege then null;
  end;
  begin
    update public.profiles set focus_min = 0 where user_id = auth.uid();
    raise exception 'FAIL: invalid focus accepted';
  exception when check_violation then null;
  end;
  begin
    update public.profiles set timezone = 'Not/A_Timezone' where user_id = auth.uid();
    raise exception 'FAIL: invalid timezone accepted';
  exception when check_violation then null;
  end;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $$ begin
  if (select count(*) from public.profiles) <> 1 then raise exception 'FAIL: account B isolation'; end if;
  if exists (select 1 from public.profiles where display_name = 'Perfil A') then raise exception 'FAIL: foreign read'; end if;
  delete from public.profiles where user_id = auth.uid();
  begin
    insert into public.profiles(user_id) values ('00000000-0000-4000-8000-000000000001');
    raise exception 'FAIL: foreign insert';
  exception when insufficient_privilege then null;
  end;
  insert into public.profiles(user_id) values (auth.uid());
  if (select count(*) from public.profiles) <> 1 then raise exception 'FAIL: own insert'; end if;
end $$;

reset role;
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
do $$ begin
  begin
    perform * from public.profiles;
    raise exception 'FAIL: anonymous read';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.profiles(user_id) values ('00000000-0000-4000-8000-000000000003');
    raise exception 'FAIL: anonymous write';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
rollback;
select 'PASS: profiles provisioning, constraints and RLS' as result;
