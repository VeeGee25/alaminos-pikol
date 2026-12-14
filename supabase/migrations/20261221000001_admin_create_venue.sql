-- Admins can add a venue on an owner's behalf. The venue belongs to the owner
-- and starts unpublished, so they set up courts, prices and payment themselves.
create or replace function public.admin_create_venue(
  p_owner_id uuid,
  p_name text,
  p_slug text,
  p_barangay text,
  p_address text,
  p_lat double precision,
  p_lng double precision,
  p_contact_number text default null,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Only admins can add venues for owners' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = p_owner_id and role = 'owner' and not is_suspended and deleted_at is null
  ) then
    raise exception 'Pick an active court owner.' using errcode = 'P0001';
  end if;
  if p_lat is null or p_lng is null then
    raise exception 'Pin the venue on the map.' using errcode = '22023';
  end if;

  insert into public.venues (owner_id, name, slug, barangay, address, lat, lng, contact_number, description)
  values (p_owner_id, p_name, p_slug, p_barangay, p_address, p_lat, p_lng, p_contact_number, p_description)
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function
  public.admin_create_venue(uuid, text, text, text, text, double precision, double precision, text, text)
from public, anon;
grant execute on function
  public.admin_create_venue(uuid, text, text, text, text, double precision, double precision, text, text)
to authenticated;
