\set ON_ERROR_STOP on
begin;

create role authenticated;
create role anon;
create schema auth;
grant usage on schema auth to authenticated;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

insert into auth.users values
  ('00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002');

\ir ../migrations/20261206000000_create_scan_history.sql
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
insert into scan_history (scan_id, risk_score, risk_level)
values ('00000000-0000-4000-8000-000000000011', 0, 'LOW');

reset role;
\ir ../migrations/20261212000000_add_history_evidence_metadata.sql
set local role authenticated;
do $$
begin
  if (select count(*) from scan_history where decision is null and indicator_ids is null) <> 1 then
    raise exception 'Expected legacy scan with null evidence metadata';
  end if;
end $$;

insert into scan_history (scan_id, risk_score, risk_level, decision, indicator_ids)
values ('00000000-0000-4000-8000-000000000012', 43, 'MODERATE', 'Review', array['override']);

do $$
begin
  begin
    insert into scan_history (scan_id, risk_score, risk_level, decision, indicator_ids)
    values ('00000000-0000-4000-8000-000000000013', 43, 'MODERATE', 'Review', array['unknown']);
    raise exception 'Unexpected acceptance of unrecognized detector ID';
  exception when check_violation then null;
  end;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $$
begin
  if exists (select 1 from scan_history) then raise exception 'Cross-account read was allowed'; end if;
  delete from scan_history where scan_id = '00000000-0000-4000-8000-000000000012';
  if found then raise exception 'Cross-account delete was allowed'; end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
do $$
begin
  delete from scan_history where scan_id = '00000000-0000-4000-8000-000000000012';
  if not found then raise exception 'Owner could not delete a saved scan'; end if;
end $$;

rollback;
