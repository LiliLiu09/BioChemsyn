-- Product category tree edited from Admin > Category management.
-- One row holds the whole two-level tree. Until a row exists the site uses its built-in default tree.
-- Safe to run more than once.
create table if not exists public.catalog_category_tree (
  id text primary key default 'main',
  tree jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.catalog_category_tree enable row level security;
revoke all on table public.catalog_category_tree from public, anon, authenticated;
grant all on table public.catalog_category_tree to service_role;
