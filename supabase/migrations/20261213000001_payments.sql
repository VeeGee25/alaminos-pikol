-- Phase 7: payments (no gateway).
--   * payment-proofs bucket: "<booking_id>/<file>"; the booker uploads, the
--     booker and the venue owner read (signed URLs)
--   * submit_payment_proof: GCash bookings, once the booking has started
--   * owner_confirm_payment (also "mark paid" for cash), owner_reject_payment
--   * owner_mark_no_show: after the booking ends (and undo)
--   * player_payment_record: no-shows and unpaid past bookings, for owners
--   * notifications for proof submitted / payment confirmed / rejected

alter table public.bookings
  add column payment_submitted_at timestamptz,
  add column no_show_marked_at timestamptz;

create index bookings_payment_status_idx on public.bookings (payment_status, ends_at)
  where status in ('pending', 'accepted', 'auto_accepted');

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

/** "₱500" or "₱1,250.50" (same as peso() in lib/schedule.ts). */
create or replace function public.peso_label(p_amount numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select '₱' || case
    when p_amount = trunc(p_amount) then to_char(p_amount, 'FM999,999,990')
    else to_char(p_amount, 'FM999,999,990.00')
  end;
$$;

-- Lock a booking for a payment action and check the caller is its venue owner (or admin).
create or replace function public.payment_booking_for_owner(p_booking_id uuid)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.bookings;
  v_owner uuid;
begin
  select b.* into v_b from public.bookings b where b.id = p_booking_id for update;
  if not found then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;
  select ve.owner_id into v_owner
    from public.courts c join public.venues ve on ve.id = c.venue_id
    where c.id = v_b.court_id;
  if v_owner is distinct from auth.uid() and not public.is_admin() then
    raise exception 'Only the venue owner can manage this payment.' using errcode = '42501';
  end if;
  if public.effective_booking_status(v_b.status, v_b.respond_by) not in ('accepted', 'auto_accepted') then
    raise exception 'Only confirmed bookings have a payment.' using errcode = 'P0001';
  end if;
  return v_b;
end;
$$;

-- ---------------------------------------------------------------------------
-- Player: send proof
-- ---------------------------------------------------------------------------

/**
 * The player sends GCash / QR Ph proof: the reference number and a screenshot
 * already uploaded to payment-proofs/<booking_id>/. Allowed once the booking
 * has started, while it's unpaid.
 */
create or replace function public.submit_payment_proof(p_booking_id uuid, p_reference text, p_proof_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.bookings;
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
  if v_b.payment_status = 'proof_submitted' then
    raise exception 'You already sent proof. The venue will confirm it soon.' using errcode = 'P0001';
  end if;
  if v_b.payment_status <> 'unpaid' then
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
end;
$$;

-- ---------------------------------------------------------------------------
-- Owner: confirm / reject / no-show
-- ---------------------------------------------------------------------------

/** Confirm a player's proof, or mark an unpaid booking paid (e.g. cash at the venue). */
create or replace function public.owner_confirm_payment(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.bookings := public.payment_booking_for_owner(p_booking_id);
begin
  if v_b.payment_status = 'paid' then
    raise exception 'This booking is already paid.' using errcode = 'P0001';
  end if;
  if v_b.payment_status = 'not_applicable' then
    raise exception 'This booking has no payment.' using errcode = 'P0001';
  end if;
  update public.bookings
    set payment_status = 'paid', paid_confirmed_at = now(), payment_note = null
    where id = p_booking_id;
end;
$$;

/** Reject submitted proof with a note; the booking goes back to unpaid. */
create or replace function public.owner_reject_payment(p_booking_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.bookings := public.payment_booking_for_owner(p_booking_id);
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if v_b.payment_status <> 'proof_submitted' then
    raise exception 'There''s no proof waiting for review.' using errcode = 'P0001';
  end if;
  if v_note is null or char_length(v_note) < 3 then
    raise exception 'Tell the player what''s wrong with the payment.' using errcode = 'P0001';
  end if;
  if char_length(v_note) > 500 then
    raise exception 'Keep the note under 500 characters.' using errcode = 'P0001';
  end if;
  update public.bookings
    set payment_status = 'unpaid', payment_note = v_note, payment_submitted_at = null
    where id = p_booking_id;
end;
$$;

/** Mark (or unmark) a booking as a no-show, after it ends. Paid bookings can't be no-shows. */
create or replace function public.owner_mark_no_show(p_booking_id uuid, p_no_show boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.bookings := public.payment_booking_for_owner(p_booking_id);
begin
  if v_b.ends_at > now() then
    raise exception 'You can mark a no-show after the booking ends.' using errcode = 'P0001';
  end if;
  if coalesce(p_no_show, true) and v_b.payment_status = 'paid' then
    raise exception 'This booking is paid, so it can''t be a no-show.' using errcode = 'P0001';
  end if;
  update public.bookings
    set is_no_show = coalesce(p_no_show, true),
        no_show_marked_at = case when coalesce(p_no_show, true) then now() end
    where id = p_booking_id;
end;
$$;

/**
 * A player's history across all venues, for owners deciding whether to trust
 * a booking: no-shows, and past confirmed bookings still unpaid.
 */
create or replace function public.player_payment_record(p_user_id uuid)
returns table (no_shows integer, unpaid_past integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.is_player_of_mine(p_user_id) or public.is_admin()) then
    raise exception 'Player not found.' using errcode = '42501';
  end if;
  return query
  select
    count(*) filter (where b.is_no_show)::int,
    count(*) filter (where not b.is_no_show and b.payment_status = 'unpaid')::int
  from public.bookings b
  where b.booked_by = p_user_id
    and b.ends_at <= now()
    and public.effective_booking_status(b.status, b.respond_by) in ('accepted', 'auto_accepted');
end;
$$;

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------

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

  if new.payment_status = 'proof_submitted' then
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

create trigger bookings_payment_notify
  after update of payment_status on public.bookings
  for each row execute function public.bookings_payment_notify();

-- ---------------------------------------------------------------------------
-- Storage: payment-proofs
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('payment-proofs', 'payment-proofs', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

/** Storage check for "<booking_id>/<file>": the booker may write; booker, venue owner and admins may read. */
create or replace function public.payment_proof_access(p_name text, p_write boolean)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  begin
    v_id := split_part(p_name, '/', 1)::uuid;
  exception when others then
    return false;
  end;
  if p_write then
    return exists (select 1 from public.bookings b where b.id = v_id and b.booked_by = auth.uid());
  end if;
  return exists (
    select 1 from public.bookings b
    where b.id = v_id and (b.booked_by = auth.uid() or public.owns_court(b.court_id))
  ) or public.is_admin();
end;
$$;

-- Proofs are evidence: they can be added and read, never changed or deleted by users.
create policy "payment-proofs: booker insert"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'payment-proofs' and public.payment_proof_access(name, true));
create policy "payment-proofs: booker, owner or admin read"
  on storage.objects for select to authenticated
  using (bucket_id = 'payment-proofs' and public.payment_proof_access(name, false));

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke execute on function
  public.payment_booking_for_owner(uuid),
  public.bookings_payment_notify()
from public, anon, authenticated;

revoke execute on function
  public.submit_payment_proof(uuid, text, text),
  public.owner_confirm_payment(uuid),
  public.owner_reject_payment(uuid, text),
  public.owner_mark_no_show(uuid, boolean),
  public.player_payment_record(uuid),
  public.payment_proof_access(text, boolean)
from public, anon;

grant execute on function
  public.submit_payment_proof(uuid, text, text),
  public.owner_confirm_payment(uuid),
  public.owner_reject_payment(uuid, text),
  public.owner_mark_no_show(uuid, boolean),
  public.player_payment_record(uuid),
  public.payment_proof_access(text, boolean)
to authenticated;

grant execute on function public.peso_label(numeric) to anon, authenticated;
