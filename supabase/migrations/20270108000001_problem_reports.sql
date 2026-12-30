-- "Report a problem".
--   * problem_reports: what a visitor or user said went wrong. Admins read it;
--     rows are written only through submit_problem_report, which the server
--     alone may call, so the rate limit can't be skipped or spoofed
--   * problem-screenshots bucket: private; the server uploads, admins read
--   * every new report notifies the admins

-- New values can't be used in this transaction, only inside function bodies
-- that run later.
alter type public.notification_type add value if not exists 'problem_reported';

create table public.problem_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  description text not null check (char_length(description) between 5 and 2000),
  -- The page it happened on: a path only, without tokens or a query string.
  page_path text not null check (char_length(page_path) between 1 and 300),
  -- Only present when the reporter chose to include them.
  diagnostics jsonb check (diagnostics is null or pg_column_size(diagnostics) <= 20000),
  screenshot_path text check (char_length(screenshot_path) <= 200),
  app_version text check (char_length(app_version) <= 40),
  -- A keyed hash of the sender's address, for the rate limit. Not the address.
  sender_hash text not null check (char_length(sender_hash) <= 64),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index problem_reports_created_idx on public.problem_reports (created_at desc);
create index problem_reports_sender_idx on public.problem_reports (sender_hash, created_at);

alter table public.problem_reports enable row level security;

create policy "problem_reports: admin read"
  on public.problem_reports for select
  to authenticated
  using ((select public.is_admin()));

-- Only resolved_at can change (column privilege below).
create policy "problem_reports: admin update"
  on public.problem_reports for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "problem_reports: admin delete"
  on public.problem_reports for delete
  to authenticated
  using ((select public.is_admin()));

revoke all on public.problem_reports from anon, authenticated;
grant select, delete on public.problem_reports to authenticated;
grant update (resolved_at) on public.problem_reports to authenticated;
grant all on public.problem_reports to service_role;

/**
 * Store a report and tell the admins. Refuses (P0001) past 5 an hour from one
 * sender, or 100 an hour from everyone together.
 */
create or replace function public.submit_problem_report(
  p_sender_hash text,
  p_description text,
  p_page_path text,
  p_user_id uuid default null,
  p_diagnostics jsonb default null,
  p_app_version text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_admin uuid;
begin
  -- One at a time, so parallel requests can't slip past the count.
  perform pg_advisory_xact_lock(hashtext('submit_problem_report'));

  if (select count(*) from public.problem_reports
        where sender_hash = p_sender_hash and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.problem_reports where created_at > now() - interval '1 hour') >= 100 then
    raise exception 'You''ve sent several reports just now. Please try again in an hour.' using errcode = 'P0001';
  end if;

  insert into public.problem_reports (sender_hash, description, page_path, user_id, diagnostics, app_version)
  values (p_sender_hash, btrim(p_description), p_page_path, p_user_id, p_diagnostics, p_app_version)
  returning id into v_id;

  for v_admin in select id from public.profiles where role = 'admin' loop
    perform public.notify(v_admin, 'problem_reported', 'New problem report',
      left(btrim(p_description), 200), '/admin/problems');
  end loop;

  return v_id;
end;
$$;

revoke all on function public.submit_problem_report(text, text, text, uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.submit_problem_report(text, text, text, uuid, jsonb, text) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('problem-screenshots', 'problem-screenshots', false, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "problem-screenshots: admin read"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'problem-screenshots' and (select public.is_admin()));

create policy "problem-screenshots: admin delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'problem-screenshots' and (select public.is_admin()));

alter publication supabase_realtime add table public.problem_reports;
