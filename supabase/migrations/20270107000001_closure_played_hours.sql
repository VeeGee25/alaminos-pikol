-- Closures and owner cancellations never take away hours already played.
--   * finished bookings are left alone
--   * a game in progress is cut short and charged only for the hours played
--   * a booking with no hours played is cancelled, as before

-- Set only on a booking that was cut short: what it was before.
alter table public.bookings
  add column original_ends_at timestamptz,
  add column original_total numeric(10, 2);

/**
 * Internal: cut a live booking off at p_cut (on the hour, inside the booking),
 * keeping the price of the hours before it, and tell the player.
 */
create or replace function public.end_booking_early(
  p_booking_id uuid,
  p_cut timestamptz,
  p_reason public.cancel_reason,
  p_note text,
  p_closure_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.bookings;
  v_new public.bookings;
  v_hours integer;
  v_breakdown jsonb;
  v_total numeric(10, 2);
  v record;
begin
  select * into v_old from public.bookings where id = p_booking_id for update;
  v_hours := (extract(epoch from p_cut - v_old.starts_at) / 3600)::integer;

  select jsonb_agg(e.line order by e.n), sum((e.line ->> 'rate')::numeric)
    into v_breakdown, v_total
    from jsonb_array_elements(v_old.price_breakdown) with ordinality as e(line, n)
    where e.n <= v_hours;

  update public.bookings
    set ends_at = p_cut,
        hours = v_hours,
        price_breakdown = v_breakdown,
        total_amount = v_total,
        original_ends_at = coalesce(original_ends_at, ends_at),
        original_total = coalesce(original_total, total_amount),
        cancel_reason = p_reason,
        cancel_note = p_note,
        closure_id = p_closure_id
    where id = p_booking_id
    returning * into v_new;

  -- An owner's own Open Play booking has no player to tell.
  if v_new.payment_status = 'not_applicable' then
    return;
  end if;

  select c.name as court_name, ve.name as venue_name, ve.contact_number
    into v
    from public.courts c join public.venues ve on ve.id = c.venue_id
    where c.id = v_new.court_id;

  perform public.notify(v_new.booked_by, 'booking_cancelled_by_owner',
    case when p_closure_id is not null then 'Court closed: booking ended early' else 'Booking ended early by the venue' end,
    v.venue_name || ' ended your booking early: ' || v.court_name || ', '
      || public.booking_time_label(v_new.starts_at, v_new.ends_at)
      || '. Reason: ' || public.cancel_reason_label(p_reason)
      || coalesce(' (' || nullif(btrim(p_note), '') || ')', '')
      || '. You now owe ₱' || trim_scale(v_new.total_amount) || ' instead of ₱' || trim_scale(v_old.total_amount) || '.'
      || coalesce(' Questions? Call ' || v.contact_number || '.', ''),
    '/bookings/' || v_new.id::text, v_new.id);
end;
$$;

revoke execute on function public.end_booking_early(uuid, timestamptz, public.cancel_reason, text, uuid)
  from public, anon, authenticated;

/** Owner cancels a confirmed booking. Hours already played stay charged. */
create or replace function public.owner_cancel_booking(p_booking_id uuid, p_reason public.cancel_reason, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_b record;
  v_status public.booking_status;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_cut timestamptz := date_trunc('hour', now());
begin
  select b.id, b.status, b.respond_by, b.starts_at, b.ends_at, v.owner_id
    into v_b
    from public.bookings b
    join public.courts c on c.id = b.court_id
    join public.venues v on v.id = c.venue_id
    where b.id = p_booking_id
    for update of b;
  if not found then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;
  if v_b.owner_id is distinct from v_uid and not public.is_admin() then
    raise exception 'Only the venue owner can cancel this booking.' using errcode = '42501';
  end if;
  if p_reason is null then
    raise exception 'Choose a reason.' using errcode = 'P0001';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Keep the note under 500 characters.' using errcode = 'P0001';
  end if;

  v_status := public.effective_booking_status(v_b.status, v_b.respond_by);
  if v_status = 'pending' then
    raise exception 'This is still a request. Reject it instead.' using errcode = 'P0001';
  end if;
  if v_status not in ('accepted', 'auto_accepted') then
    raise exception 'This booking is already cancelled or declined.' using errcode = 'P0001';
  end if;
  if v_b.ends_at <= now() then
    raise exception 'This booking has already ended.' using errcode = 'P0001';
  end if;

  if v_cut > v_b.starts_at then
    perform public.end_booking_early(p_booking_id, v_cut, p_reason, v_note);
  else
    update public.bookings
      set status = 'cancelled_by_owner', cancel_reason = p_reason, cancel_note = v_note, cancelled_at = now()
      where id = p_booking_id;
  end if;
end;
$$;

/** Live bookings a closure would cancel or cut short (for the confirm step). */
create or replace function public.closure_conflicts(
  p_venue_id uuid,
  p_court_ids uuid[],
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int
  from public.bookings b
  where b.court_id = any (public.closure_targets(p_venue_id, p_court_ids, p_starts_at, p_ends_at))
    and b.status in ('pending', 'accepted', 'auto_accepted')
    and b.ends_at > now()
    and b.during && tstzrange(p_starts_at, p_ends_at, '[)');
$$;

/**
 * Close courts for a time range (empty p_court_ids = every court of the
 * venue). An overlapping live booking that hasn't ended is cut short at the
 * later of the closure start and the current hour; if that leaves no hours, it
 * is cancelled. Returns {"closures": n, "cancelled": n, "shortened": n}.
 */
create or replace function public.create_closure(
  p_venue_id uuid,
  p_court_ids uuid[],
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_reason public.cancel_reason,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_courts uuid[];
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_court uuid;
  v_closure uuid;
  v_booking uuid;
  v_cut timestamptz := greatest(p_starts_at, date_trunc('hour', now()));
  v_cancelled integer := 0;
  v_shortened integer := 0;
  v_n integer;
begin
  v_courts := public.closure_targets(p_venue_id, p_court_ids, p_starts_at, p_ends_at);
  if p_reason is null then
    raise exception 'Choose a reason.' using errcode = 'P0001';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Keep the note under 500 characters.' using errcode = 'P0001';
  end if;

  foreach v_court in array v_courts loop
    insert into public.court_closures (court_id, starts_at, ends_at, reason, note, created_by)
      values (v_court, p_starts_at, p_ends_at, p_reason, v_note, auth.uid())
      returning id into v_closure;

    for v_booking in
      select b.id from public.bookings b
      where b.court_id = v_court
        and b.status in ('pending', 'accepted', 'auto_accepted')
        and b.ends_at > now()
        and b.starts_at < v_cut
        and b.during && tstzrange(p_starts_at, p_ends_at, '[)')
    loop
      perform public.end_booking_early(v_booking, v_cut, p_reason,
        coalesce(v_note, 'The court is closed at this time.'), v_closure);
      v_shortened := v_shortened + 1;
    end loop;

    -- Shortened bookings now end at v_cut, so only the unplayed ones remain.
    update public.bookings
      set status = 'cancelled_by_owner',
          cancel_reason = p_reason,
          cancel_note = coalesce(v_note, 'The court is closed at this time.'),
          cancelled_at = now(),
          closure_id = v_closure
      where court_id = v_court
        and status in ('pending', 'accepted', 'auto_accepted')
        and ends_at > now()
        and starts_at >= v_cut
        and during && tstzrange(p_starts_at, p_ends_at, '[)');
    get diagnostics v_n = row_count;
    v_cancelled := v_cancelled + v_n;
  end loop;

  return jsonb_build_object('closures', cardinality(v_courts), 'cancelled', v_cancelled, 'shortened', v_shortened);
end;
$$;
