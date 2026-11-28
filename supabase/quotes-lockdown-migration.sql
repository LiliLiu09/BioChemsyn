-- Defence in depth for customer inquiries (names, emails, phone numbers).
-- Row level security already blocks the public API keys; this also removes their table privileges.
-- The website reads and writes quotes with the server-side service role, which is unaffected.
-- Safe to run more than once.
revoke all on table public.quotes from public, anon, authenticated;
grant all on table public.quotes to service_role;
