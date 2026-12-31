-- Players pay after their game, so ask for GCash proof once it ends.
-- (Cash is collected at the venue, and many venues never record it here.)

alter type public.notification_type add value if not exists 'payment_due';

create or replace function public.send_payment_due_notices()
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
    'payment_due',
    'Time to pay for your game',
    left('Send ₱' || trim(to_char(b.total_amount, 'FM999999990.##'), '.') || ' to ' || ve.name
      || ' by GCash, then upload your proof. ' || public.booking_time_label(b.starts_at, b.ends_at) || '.', 1000),
    '/bookings/' || b.id::text,
    b.id
  from public.bookings b
  join public.courts c on c.id = b.court_id
  join public.venues ve on ve.id = c.venue_id
  where b.payment_method = 'gcash_qr'
    and b.payment_status = 'unpaid'
    and b.total_amount > 0
    and b.is_no_show is not true
    and public.effective_booking_status(b.status, b.respond_by) in ('accepted', 'auto_accepted')
    -- Only games that just ended: turning this on doesn't chase old ones.
    and b.ends_at <= now()
    and b.ends_at > now() - interval '1 hour'
    and not exists (
      select 1 from public.notifications n where n.booking_id = b.id and n.type = 'payment_due'
    );
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.send_payment_due_notices() from public, anon, authenticated;

-- A push without the database password runs as a temporary login role; the job must belong to postgres.
set role postgres;

select cron.schedule('payment-due-notices', '*/5 * * * *', $$select public.send_payment_due_notices()$$);
