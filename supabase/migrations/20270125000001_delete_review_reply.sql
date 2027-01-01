-- An owner can take back a public reply (owner_reply_review only replaces it).

/** Remove the venue owner's reply from a review. */
create function public.owner_delete_review_reply(p_review_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_venue uuid;
begin
  select venue_id into v_venue from public.reviews where id = p_review_id for update;
  if not found or not (public.owns_venue(v_venue) or public.is_admin()) then
    raise exception 'Review not found.' using errcode = 'P0002';
  end if;
  update public.reviews set owner_reply = null, owner_replied_at = null where id = p_review_id;
end;
$$;

revoke execute on function public.owner_delete_review_reply(uuid) from public, anon;
grant execute on function public.owner_delete_review_reply(uuid) to authenticated;
