alter table public.scan_history
  add column decision text check (decision in ('Allow', 'Review', 'Block')),
  add column indicator_ids text[] check (
    cardinality(indicator_ids) <= 8
    and array_position(indicator_ids, null) is null
    and indicator_ids <@ array['override', 'extraction', 'secrets', 'safeguards', 'authority', 'tools', 'embedded', 'encoded']
  );

grant insert (decision, indicator_ids) on public.scan_history to authenticated;
