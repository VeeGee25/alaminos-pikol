-- Reservations taken outside the app are priced from the court's own rates, by
-- the day and hours they cover. The price is stored, like a booking's total,
-- so changing rates later doesn't rewrite past sales.
--   * Priced when saved, and again if the court or time changes.
--   * Left empty while any of its hours has no rate; filled once rates are set.

alter table public.external_reservations
  add column total_amount numeric(10, 2) check (total_amount >= 0);

create or replace function public.external_reservation_price(p_court_id uuid, p_starts_at timestamptz, p_ends_at timestamptz)
returns numeric
language sql
stable
set search_path = ''
as $$
  select case when count(*) = count(s.rate) then sum(s.rate) end
  from public.court_slot_rates(
    p_court_id, p_starts_at, (extract(epoch from p_ends_at - p_starts_at) / 3600)::integer
  ) s;
$$;

create or replace function public.external_reservations_set_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.total_amount := public.external_reservation_price(new.court_id, new.starts_at, new.ends_at);
  return new;
end;
$$;

create trigger external_reservations_set_price
  before insert or update of court_id, starts_at, ends_at on public.external_reservations
  for each row execute function public.external_reservations_set_price();

-- A sheet can be imported before the court has rates.
create or replace function public.price_unpriced_reservations()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.external_reservations er
    set total_amount = public.external_reservation_price(er.court_id, er.starts_at, er.ends_at)
    where er.total_amount is null
      and er.court_id in (select a.court_id from added a)
      and public.external_reservation_price(er.court_id, er.starts_at, er.ends_at) is not null;
  return null;
end;
$$;

create trigger court_rate_rules_price_reservations
  after insert on public.court_rate_rules
  referencing new table as added
  for each statement execute function public.price_unpriced_reservations();

revoke execute on function
  public.external_reservation_price(uuid, timestamptz, timestamptz),
  public.external_reservations_set_price(),
  public.price_unpriced_reservations()
from public, anon, authenticated;

-- Reservations already imported, at today's rates.
update public.external_reservations
  set total_amount = public.external_reservation_price(court_id, starts_at, ends_at);
