-- Street address is optional for a venue: an empty string is allowed (barangay still locates it).
alter table public.venues drop constraint if exists venues_address_check;
alter table public.venues
  add constraint venues_address_check check (char_length(btrim(address)) <= 300);
