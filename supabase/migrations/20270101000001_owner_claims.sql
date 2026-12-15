-- Claim links: an admin creates a court owner's account without an email, and
-- the owner adds their own through a private link (/claim/<token>).
--   * only the token's SHA-256 is stored
--   * written by the server with the service role, read by admins
--   * removed once the owner first signs in, or the account is deleted

create table public.owner_claims (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

comment on table public.owner_claims is 'Owner accounts waiting to be claimed; the row goes away at first sign-in.';

alter table public.owner_claims enable row level security;

create policy "owner_claims: admin read"
  on public.owner_claims for select
  to authenticated
  using ((select public.is_admin()));

revoke all on public.owner_claims from anon, authenticated;
grant select on public.owner_claims to authenticated;
grant all on public.owner_claims to service_role;

-- A first sign-in means the owner opened the email sent to their own address.
create or replace function public.close_owner_claim_on_sign_in()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.owner_claims where user_id = new.id;
  return new;
end;
$$;

create trigger owner_claim_closed_on_sign_in
  after update of last_sign_in_at on auth.users
  for each row
  when (old.last_sign_in_at is null and new.last_sign_in_at is not null)
  execute function public.close_owner_claim_on_sign_in();

create or replace function public.close_owner_claim_on_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.owner_claims where user_id = new.id;
  return new;
end;
$$;

create trigger owner_claim_closed_on_delete
  after update of deleted_at on public.profiles
  for each row
  when (new.deleted_at is not null)
  execute function public.close_owner_claim_on_delete();

revoke execute on function public.close_owner_claim_on_sign_in() from public, anon, authenticated;
revoke execute on function public.close_owner_claim_on_delete() from public, anon, authenticated;
