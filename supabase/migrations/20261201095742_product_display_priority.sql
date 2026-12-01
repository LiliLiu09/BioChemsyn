alter table public.products add column if not exists priority integer;
alter table public.products add constraint products_priority_positive check (priority is null or priority > 0);
comment on column public.products.priority is 'Admin display priority: positive integers, 1 first, null last. Shared by Chinese and English.';
