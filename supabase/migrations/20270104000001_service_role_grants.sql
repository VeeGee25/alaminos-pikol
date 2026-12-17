-- The server's admin client (service_role) writes profiles, venues, sheets and
-- more. Local Postgres grants it that by default, but the hosted project did
-- not, so adding a court owner failed after the account was created. It
-- bypasses RLS, so this only restores what the role is meant to have.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
