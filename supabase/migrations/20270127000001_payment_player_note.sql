-- A player can add a note to their GCash proof, e.g. what they bought from the
-- court's pantry. payment_note stays the venue's reason for rejecting a proof.

alter table public.bookings
  add column payment_player_note text check (char_length(payment_player_note) <= 300);

-- p_note has a default, so pages sending three arguments keep working.
drop function public.submit_payment_proof(uuid, text, text);

create function public.submit_payment_proof(p_booking_id uuid, p_reference text, p_proof_path text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.bookings;
  v record;
  v_player text;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found or v_b.booked_by is distinct from auth.uid() then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;
  if public.effective_booking_status(v_b.status, v_b.respond_by) not in ('accepted', 'auto_accepted') then
    raise exception 'Only confirmed bookings can be paid.' using errcode = 'P0001';
  end if;
  if v_b.payment_method <> 'gcash_qr' then
    raise exception 'This booking is paid at the venue.' using errcode = 'P0001';
  end if;
  if v_b.starts_at > now() then
    raise exception 'You can send payment once your booking starts.' using errcode = 'P0001';
  end if;
  if v_b.payment_status not in ('unpaid', 'proof_submitted') then
    raise exception 'This booking is already paid.' using errcode = 'P0001';
  end if;
  if p_proof_path is null or split_part(p_proof_path, '/', 1) <> p_booking_id::text
     or not exists (select 1 from storage.objects o where o.bucket_id = 'payment-proofs' and o.name = p_proof_path) then
    raise exception 'Upload a screenshot of your payment.' using errcode = 'P0001';
  end if;

  if char_length(v_note) > 300 then
    raise exception 'Keep the note under 300 characters.' using errcode = 'P0001';
  end if;

  update public.bookings
    set payment_status = 'proof_submitted',
        payment_reference = null,
        payment_player_note = v_note,
        payment_proof_path = p_proof_path,
        payment_submitted_at = now(),
        payment_note = null
    where id = p_booking_id;

  -- The payment trigger only fires when the status changes, so tell the owner about a replacement here.
  if v_b.payment_status = 'proof_submitted' then
    select c.name as court_name, ve.name as venue_name, ve.owner_id
      into v
      from public.courts c join public.venues ve on ve.id = c.venue_id
      where c.id = v_b.court_id;
    select coalesce(p.full_name, 'A player') into v_player from public.profiles p where p.id = v_b.booked_by;
    perform public.notify(v.owner_id, 'payment_proof_submitted', 'Payment proof replaced',
      v_player || ' sent a new GCash screenshot for ' || v.venue_name || ', ' || v.court_name || ' on '
        || public.booking_time_label(v_b.starts_at, v_b.ends_at) || '. Check it and confirm.' || coalesce(' Note: ' || v_note, ''),
      '/owner/bookings/' || v_b.id::text, v_b.id);
  end if;
end;
$$;

revoke execute on function public.submit_payment_proof(uuid, text, text, text) from public, anon;
grant execute on function public.submit_payment_proof(uuid, text, text, text) to authenticated;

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
        || v.court_name || ' on ' || v_when || '. Check it and confirm.' || coalesce(' Note: ' || new.payment_player_note, ''),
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
  elsif old.payment_status = 'paid' then
    perform public.notify(new.booked_by, 'payment_rejected', 'Payment no longer marked paid',
      v.venue_name || ' took back the "paid" mark on your booking for ' || v_when
        || '. Ask them if this looks wrong.',
      '/bookings/' || new.id::text, new.id);
  end if;
  return null;
end;
$$;
