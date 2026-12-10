-- Phase 6: notifications.
--   * notifications: one row per event per recipient (the in-app bell reads
--     these through Realtime). Rows are written only by triggers and
--     security definer functions, never by clients.
--   * notification_preferences: email / push on or off per user
--   * push_subscriptions: one row per browser that enabled push
--   * triggers on bookings and owner_applications create the rows
--   * a dispatch trigger (pg_net) calls the dispatch-notification Edge
--     Function for every new row; it sends the email and push messages
--   * send_booking_reminders: pg_cron, every 5 minutes, 2 hours before start

create extension if not exists pg_net with schema extensions;

-- ---------------------------------------------------------------------------
-- Types and tables
-- ---------------------------------------------------------------------------

-- Every event in the spec, including those later phases start sending.
create type public.notification_type as enum (
  'booking_request',
  'booking_auto_accepted',
  'booking_accepted',
  'booking_rejected',
  'booking_cancelled_by_player',
  'booking_cancelled_by_owner',
  'booking_reminder',
  'payment_proof_submitted',
  'payment_confirmed',
  'payment_rejected',
  'open_play_joined',
  'open_play_left',
  'open_play_full',
  'open_play_cancelled',
  'review_new',
  'application_submitted',
  'application_approved',
  'application_rejected',
  'test'
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type public.notification_type not null,
  title text not null check (char_length(title) between 1 and 200),
  body text not null check (char_length(body) <= 1000),
  -- An in-app path, e.g. /bookings/<id>.
  link text check (link is null or link ~ '^/[^/]'),
  booking_id uuid references public.bookings (id) on delete cascade,
  read_at timestamptz,
  email_sent_at timestamptz,
  push_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;
-- One reminder per booking and person.
create unique index notifications_one_reminder
  on public.notifications (booking_id, user_id) where type = 'booking_reminder';

create trigger notifications_set_updated_at
  before update on public.notifications
  for each row execute function public.set_updated_at();

create table public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  email_enabled boolean not null default true,
  push_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger notification_preferences_set_updated_at
  before update on public.notification_preferences
  for each row execute function public.set_updated_at();

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 1 and 200),
  auth text not null check (char_length(auth) between 1 and 100),
  user_agent text check (user_agent is null or char_length(user_agent) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

create trigger push_subscriptions_set_updated_at
  before update on public.push_subscriptions
  for each row execute function public.set_updated_at();

-- Everyone gets preferences (all on) when their profile is created.
create or replace function public.profiles_create_preferences()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notification_preferences (user_id) values (new.id) on conflict (user_id) do nothing;
  return null;
end;
$$;

create trigger profiles_create_preferences
  after insert on public.profiles
  for each row execute function public.profiles_create_preferences();

insert into public.notification_preferences (user_id)
select id from public.profiles
on conflict (user_id) do nothing;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.push_subscriptions enable row level security;

create policy "notifications: read own"
  on public.notifications for select
  to authenticated
  using (user_id = (select auth.uid()));

-- Only read_at can change (column privilege below).
create policy "notifications: mark own read"
  on public.notifications for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "notification_preferences: read own"
  on public.notification_preferences for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "notification_preferences: update own"
  on public.notification_preferences for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "push_subscriptions: read own"
  on public.push_subscriptions for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "push_subscriptions: delete own"
  on public.push_subscriptions for delete
  to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.notifications, public.notification_preferences, public.push_subscriptions from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant select on public.notification_preferences to authenticated;
grant update (email_enabled, push_enabled) on public.notification_preferences to authenticated;
grant select, delete on public.push_subscriptions to authenticated;

-- The bell counts new rows live (RLS limits each user to their own).
alter publication supabase_realtime add table public.notifications;

-- ---------------------------------------------------------------------------
-- Push subscriptions
-- ---------------------------------------------------------------------------

/**
 * Save this browser's push subscription for the caller. An endpoint belongs
 * to one browser, so if someone else signed in there before, it moves to the
 * caller.
 */
create or replace function public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Log in to turn on notifications.' using errcode = '42501';
  end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000
     or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception 'This browser sent an invalid push subscription.' using errcode = '22023';
  end if;

  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (v_uid, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent;
end;
$$;

-- ---------------------------------------------------------------------------
-- Creating notifications
-- ---------------------------------------------------------------------------

-- Internal: add one notification.
create or replace function public.notify(
  p_user_id uuid,
  p_type public.notification_type,
  p_title text,
  p_body text,
  p_link text default null,
  p_booking_id uuid default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, type, title, body, link, booking_id)
  select p_user_id, p_type, left(p_title, 200), left(p_body, 1000), p_link, p_booking_id
  where p_user_id is not null;
$$;

/**
 * "Mon, Dec 15 · 4 PM – 6 PM", or "Fri, Dec 19 · 11 PM – Sat 1 AM" across
 * midnight (same as bookingTimeLabel in lib/bookings/status.ts).
 */
create or replace function public.booking_time_label(p_starts_at timestamptz, p_ends_at timestamptz)
returns text
language sql
stable
set search_path = ''
as $$
  select to_char(p_starts_at at time zone 'Asia/Manila', 'Dy, Mon FMDD · FMHH12 AM')
    || ' – '
    || case
         when (p_starts_at at time zone 'Asia/Manila')::date = ((p_ends_at - interval '1 second') at time zone 'Asia/Manila')::date
           then to_char(p_ends_at at time zone 'Asia/Manila', 'FMHH12 AM')
         else to_char(p_ends_at at time zone 'Asia/Manila', 'Dy FMHH12 AM')
       end;
$$;

-- Booking events → owner and player notifications.
create or replace function public.bookings_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  v_player text;
  v_where text;
  v_when text;
  v_owner_link text := '/owner/bookings/' || new.id::text;
  v_player_link text := '/bookings/' || new.id::text;
  v_reason text;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return null;
  end if;

  select c.name as court_name, ve.name as venue_name, ve.owner_id, ve.contact_number
    into v
    from public.courts c join public.venues ve on ve.id = c.venue_id
    where c.id = new.court_id;
  select coalesce(p.full_name, 'A player') into v_player from public.profiles p where p.id = new.booked_by;
  v_where := v.venue_name || ', ' || v.court_name;
  v_when := public.booking_time_label(new.starts_at, new.ends_at);

  if tg_op = 'INSERT' then
    if new.status = 'pending' then
      perform public.notify(v.owner_id, 'booking_request', 'New booking request',
        v_player || ' wants ' || v_where || ' on ' || v_when
          || '. Accept or reject within 5 minutes, or it''s accepted automatically.',
        v_owner_link, new.id);
    elsif new.status = 'auto_accepted' then
      perform public.notify(v.owner_id, 'booking_auto_accepted', 'New booking, confirmed',
        v_player || ' booked ' || v_where || ' on ' || v_when
          || '. It starts in less than 30 minutes, so it was confirmed automatically.',
        v_owner_link, new.id);
      perform public.notify(new.booked_by, 'booking_auto_accepted', 'Booking confirmed',
        'You''re booked at ' || v_where || ' on ' || v_when || '. See you on the court!',
        v_player_link, new.id);
    end if;
    return null;
  end if;

  case new.status
    when 'accepted' then
      perform public.notify(new.booked_by, 'booking_accepted', 'Booking accepted',
        v.venue_name || ' accepted your booking: ' || v.court_name || ', ' || v_when || '.',
        v_player_link, new.id);

    when 'auto_accepted' then
      -- A request whose 5-minute window ran out.
      perform public.notify(new.booked_by, 'booking_auto_accepted', 'Booking confirmed',
        'Your booking at ' || v_where || ' on ' || v_when
          || ' is confirmed. The venue didn''t respond within 5 minutes, so it was accepted automatically.',
        v_player_link, new.id);
      perform public.notify(v.owner_id, 'booking_auto_accepted', 'Booking accepted automatically',
        v_player || '''s request for ' || v_where || ' on ' || v_when
          || ' wasn''t answered within 5 minutes, so it was accepted.',
        v_owner_link, new.id);

    when 'rejected' then
      perform public.notify(new.booked_by, 'booking_rejected', 'Booking declined',
        v.venue_name || ' declined your request for ' || v.court_name || ', ' || v_when
          || '. Reason: ' || coalesce(new.rejection_reason, 'not given') || '.',
        v_player_link, new.id);

    when 'cancelled_by_player' then
      perform public.notify(v.owner_id, 'booking_cancelled_by_player',
        case when old.status = 'pending' then 'Request withdrawn' else 'Booking cancelled by player' end,
        v_player || case when old.status = 'pending' then ' withdrew their request for ' else ' cancelled ' end
          || v_where || ' on ' || v_when || '. The hours are open again.',
        v_owner_link, new.id);

    when 'cancelled_by_owner' then
      v_reason := coalesce(public.cancel_reason_label(new.cancel_reason), 'Other');
      perform public.notify(new.booked_by, 'booking_cancelled_by_owner',
        case when new.closure_id is not null then 'Court closed: booking cancelled' else 'Booking cancelled by the venue' end,
        v.venue_name || ' cancelled your booking for ' || v.court_name || ', ' || v_when
          || '. Reason: ' || v_reason
          || coalesce(' (' || nullif(btrim(new.cancel_note), '') || ')', '') || '.'
          || coalesce(' Questions? Call ' || v.contact_number || '.', ''),
        v_player_link, new.id);

    else
      null;
  end case;
  return null;
end;
$$;

create trigger bookings_notify
  after insert or update of status on public.bookings
  for each row execute function public.bookings_notify();

-- Owner applications → admins (new) and the applicant (decision).
create or replace function public.owner_applications_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid;
begin
  if tg_op = 'INSERT' then
    for v_admin in select id from public.profiles where role = 'admin' loop
      perform public.notify(v_admin, 'application_submitted', 'New owner application',
        new.business_name || ' applied to list courts at ' || new.venue_address || '.',
        '/admin/applications');
    end loop;
    return null;
  end if;

  if new.status is not distinct from old.status then
    return null;
  end if;
  if new.status = 'approved' then
    perform public.notify(new.user_id, 'application_approved', 'You''re now a court owner',
      'Your application for ' || new.business_name || ' was approved. Add your first venue to start taking bookings.'
        || coalesce(' Note from the admin: ' || nullif(btrim(new.admin_note), ''), ''),
      '/owner');
  elsif new.status = 'rejected' then
    perform public.notify(new.user_id, 'application_rejected', 'Owner application not approved',
      'Your application for ' || new.business_name || ' wasn''t approved. Reason: '
        || coalesce(new.admin_note, 'not given') || '.',
      '/owner/apply');
  end if;
  return null;
end;
$$;

create trigger owner_applications_notify
  after insert or update of status on public.owner_applications
  for each row execute function public.owner_applications_notify();

-- ---------------------------------------------------------------------------
-- Reminders
-- ---------------------------------------------------------------------------

/**
 * Remind players 2 hours before a confirmed booking starts. Runs every 5
 * minutes, so a reminder goes out between 2 hours and 1 h 55 min before.
 * Bookings made less than 2 hours ahead get none (the player just booked).
 * Returns how many reminders were sent.
 */
create or replace function public.send_booking_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  insert into public.notifications (user_id, type, title, body, link, booking_id)
  select
    b.booked_by,
    'booking_reminder',
    'Game today at ' || to_char(b.starts_at at time zone 'Asia/Manila', 'FMHH12 AM'),
    'Reminder: your booking at ' || ve.name || ', ' || c.name || ' is on '
      || public.booking_time_label(b.starts_at, b.ends_at) || '.'
      || coalesce(' Venue contact: ' || ve.contact_number || '.', ''),
    '/bookings/' || b.id::text,
    b.id
  from public.bookings b
  join public.courts c on c.id = b.court_id
  join public.venues ve on ve.id = c.venue_id
  where b.starts_at > now()
    and b.starts_at <= now() + interval '2 hours'
    and b.created_at <= b.starts_at - interval '2 hours'
    and public.effective_booking_status(b.status, b.respond_by) in ('accepted', 'auto_accepted')
  on conflict (booking_id, user_id) where type = 'booking_reminder' do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create index bookings_live_starts_idx on public.bookings (starts_at)
  where status in ('pending', 'accepted', 'auto_accepted');

select cron.schedule('booking-reminders', '*/5 * * * *', $$select public.send_booking_reminders()$$);

-- ---------------------------------------------------------------------------
-- Test notification (settings page)
-- ---------------------------------------------------------------------------

create or replace function public.send_test_notification()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Log in first.' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.notifications
    where user_id = v_uid and type = 'test' and created_at > now() - interval '30 seconds'
  ) then
    raise exception 'A test was just sent. Wait a few seconds and try again.' using errcode = 'P0001';
  end if;
  perform public.notify(v_uid, 'test', 'Test notification',
    'Notifications are working. You''ll get booking updates like this one.', '/notifications');
end;
$$;

-- ---------------------------------------------------------------------------
-- Dispatch (email + push) through the Edge Function
-- ---------------------------------------------------------------------------

/**
 * Database webhook: POST {"notification_id": ...} to the dispatch-notification
 * Edge Function. The URL and shared secret come from Vault
 * (notification_dispatch_url, notification_dispatch_secret); without a URL
 * nothing is sent and notifications stay in-app only. pg_net sends the request
 * after the transaction commits, so a rolled-back booking sends nothing.
 */
create or replace function public.notifications_dispatch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'notification_dispatch_url' limit 1;
  if v_url is null or v_url = '' then
    return null;
  end if;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'notification_dispatch_secret' limit 1;

  begin
    perform net.http_post(
      url := v_url,
      body := jsonb_build_object('notification_id', new.id),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-dispatch-secret', coalesce(v_secret, '')),
      timeout_milliseconds := 10000
    );
  exception when others then
    -- Delivery is best-effort; never fail the event that caused it.
    null;
  end;
  return null;
end;
$$;

create trigger notifications_dispatch
  after insert on public.notifications
  for each row execute function public.notifications_dispatch();

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke execute on function
  public.profiles_create_preferences(),
  public.notify(uuid, public.notification_type, text, text, text, uuid),
  public.bookings_notify(),
  public.owner_applications_notify(),
  public.send_booking_reminders(),
  public.notifications_dispatch()
from public, anon, authenticated;

revoke execute on function
  public.save_push_subscription(text, text, text, text),
  public.send_test_notification()
from public, anon;

grant execute on function
  public.save_push_subscription(text, text, text, text),
  public.send_test_notification()
to authenticated;

grant execute on function public.booking_time_label(timestamptz, timestamptz) to anon, authenticated;
