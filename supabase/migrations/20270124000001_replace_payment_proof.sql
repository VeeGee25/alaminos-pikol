-- A player who sent the wrong screenshot can replace it until the venue
-- confirms, without asking the venue to reject it first.

create or replace function public.submit_payment_proof(p_booking_id uuid, p_reference text, p_proof_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.bookings;
  v record;
  v_player text;
  v_ref text := upper(regexp_replace(btrim(coalesce(p_reference, '')), '\s+', ' ', 'g'));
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
  if v_ref !~ '^[A-Z0-9][A-Z0-9 -]{3,99}$' then
    raise exception 'Enter the reference number from your GCash receipt (letters and numbers).' using errcode = 'P0001';
  end if;
  if p_proof_path is null or split_part(p_proof_path, '/', 1) <> p_booking_id::text
     or not exists (select 1 from storage.objects o where o.bucket_id = 'payment-proofs' and o.name = p_proof_path) then
    raise exception 'Upload a screenshot of your payment.' using errcode = 'P0001';
  end if;

  update public.bookings
    set payment_status = 'proof_submitted',
        payment_reference = v_ref,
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
        || public.booking_time_label(v_b.starts_at, v_b.ends_at) || '. Reference: ' || v_ref || '. Check it and confirm.',
      '/owner/bookings/' || v_b.id::text, v_b.id);
  end if;
end;
$$;
