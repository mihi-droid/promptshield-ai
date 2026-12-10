create table public.scan_feedback (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  scan_id uuid not null,
  verdict text not null check (verdict in ('helpful', 'misleading')),
  risk_level text not null check (risk_level in ('LOW', 'MODERATE', 'HIGH', 'CRITICAL')),
  indicator_ids text[] not null check (
    cardinality(indicator_ids) <= 8 and
    indicator_ids <@ array['override', 'extraction', 'secrets', 'safeguards', 'authority', 'tools', 'embedded', 'encoded']::text[]
  ),
  created_at timestamptz not null default now(),
  primary key (user_id, scan_id)
);

alter table public.scan_feedback enable row level security;
revoke all on public.scan_feedback from public, anon, authenticated;
grant insert (scan_id, verdict, risk_level, indicator_ids) on public.scan_feedback to authenticated;
create policy "Submit own scan feedback" on public.scan_feedback
  for insert to authenticated with check ((select auth.uid()) = user_id);
