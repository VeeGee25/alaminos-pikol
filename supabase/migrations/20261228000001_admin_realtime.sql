-- Let the admin dashboard hear about changes as they happen. Realtime applies
-- each table's row level security, so a subscriber only gets the rows they can
-- already read. (bookings and external_reservations are published already.)
alter publication supabase_realtime add table
  public.profiles,
  public.venues,
  public.courts,
  public.reviews,
  public.owner_applications;
