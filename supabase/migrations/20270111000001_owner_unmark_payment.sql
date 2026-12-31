-- Owners can take back a "paid" recorded by mistake. The booking returns to
-- where it was: proof waiting for review if there is one, otherwise unpaid.

create or replace function public.owner_unmark_payment(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.bookings := public.payment_booking_for_owner(p_booking_id);
begin
  if v_b.payment_status <> 'paid' then
    raise exception 'This booking isn''t marked paid.' using errcode = 'P0001';
  end if;
  update public.bookings
    set payment_status = case when payment_proof_path is null then 'unpaid' else 'proof_submitted' end::public.payment_status,
        paid_confirmed_at = null
    where id = p_booking_id;
end;
$$;

revoke execute on function public.owner_unmark_payment(uuid) from public, anon;
grant execute on function public.owner_unmark_payment(uuid) to authenticated;

create or replace function public.bookings_payment_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  v_player text;
  v_when text;
begin
  if new.payment_status is not distinct from old.payment_status then
    return null;
  end if;
  select c.name as court_name, ve.name as venue_name, ve.owner_id
    into v
    from public.courts c join public.venues ve on ve.id = c.venue_id
    where c.id = new.court_id;
  select coalesce(p.full_name, 'A player') into v_player from public.profiles p where p.id = new.booked_by;
  v_when := public.booking_time_label(new.starts_at, new.ends_at);

  if new.payment_status = 'proof_submitted' and old.payment_status <> 'paid' then
    perform public.notify(v.owner_id, 'payment_proof_submitted', 'Payment proof received',
      v_player || ' sent ' || public.peso_label(new.total_amount) || ' by GCash for ' || v.venue_name || ', '
        || v.court_name || ' on ' || v_when || '. Reference: ' || new.payment_reference || '. Check it and confirm.',
      '/owner/bookings/' || new.id::text, new.id);
  elsif new.payment_status = 'paid' then
    perform public.notify(new.booked_by, 'payment_confirmed', 'Payment confirmed',
      v.venue_name || ' confirmed your payment of ' || public.peso_label(new.total_amount) || ' for ' || v_when
        || '. Thanks for playing!',
      '/bookings/' || new.id::text, new.id);
  elsif new.payment_status = 'unpaid' and old.payment_status = 'proof_submitted' then
    perform public.notify(new.booked_by, 'payment_rejected', 'Payment not confirmed',
      v.venue_name || ' couldn''t confirm your payment for ' || v_when || '. Note: '
        || coalesce(new.payment_note, 'none') || '. Please check and send it again.',
      '/bookings/' || new.id::text, new.id);
  end if;
  return null;
end;
$$;
