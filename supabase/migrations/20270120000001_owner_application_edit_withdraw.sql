-- An applicant can correct or withdraw their application while it waits for review.

create or replace function public.update_owner_application(
  p_business_name text,
  p_contact_number text,
  p_venue_address text,
  p_document_path text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'You need to be signed in' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles where id = v_uid and is_suspended) then
    raise exception 'Your account is suspended' using errcode = '42501';
  end if;
  if p_document_path is not null and split_part(p_document_path, '/', 1) <> v_uid::text then
    raise exception 'Invalid document' using errcode = '42501';
  end if;

  update public.owner_applications
  set business_name = btrim(p_business_name),
      contact_number = p_contact_number,
      venue_address = btrim(p_venue_address),
      document_path = nullif(p_document_path, '')
  where user_id = v_uid and status = 'pending';
  if not found then
    raise exception 'This application has already been reviewed' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.withdraw_owner_application()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'You need to be signed in' using errcode = '42501';
  end if;
  delete from public.owner_applications where user_id = v_uid and status = 'pending';
  if not found then
    raise exception 'This application has already been reviewed' using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function public.update_owner_application(text, text, text, text) from public, anon;
revoke all on function public.withdraw_owner_application() from public, anon;
grant execute on function public.update_owner_application(text, text, text, text) to authenticated;
grant execute on function public.withdraw_owner_application() to authenticated;
