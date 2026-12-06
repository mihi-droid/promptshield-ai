create table public.scan_history (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  scan_id uuid not null,
  risk_score integer not null check (risk_score between 0 and 100),
  risk_level text not null check (risk_level in ('LOW', 'MODERATE', 'HIGH', 'CRITICAL')),
  created_at timestamptz not null default now(),
  primary key (user_id, scan_id)
);

create index scan_history_user_created_idx
  on public.scan_history (user_id, created_at desc);

alter table public.scan_history enable row level security;

revoke all on public.scan_history from public, anon, authenticated;
grant select, delete on public.scan_history to authenticated;
grant insert (scan_id, risk_score, risk_level) on public.scan_history to authenticated;

create policy "Read own saved scans" on public.scan_history
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Save own scans" on public.scan_history
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Delete own saved scans" on public.scan_history
  for delete to authenticated using ((select auth.uid()) = user_id);
