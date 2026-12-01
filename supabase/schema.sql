create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  password_hash text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists admin_users_email_lower_idx
  on public.admin_users (lower(email));

create table if not exists public.admin_sessions (
  token_hash text primary key,
  user_id uuid not null references public.admin_users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists admin_sessions_user_id_idx on public.admin_sessions (user_id);
create index if not exists admin_sessions_expires_at_idx on public.admin_sessions (expires_at);

create table if not exists public.products (
  id text primary key,
  priority integer check (priority > 0),
  status text not null default 'published' check (status in ('draft', 'published')),
  deleted_at timestamptz,
  sku text not null default '',
  catalog_no text not null default '',
  cas text not null default '',
  name_cn text not null default '',
  name_en text not null default '',
  synonyms text not null default '',
  category text not null default '',
  brand text not null default '',
  formula text not null default '',
  molecular_weight text not null default '',
  purity text not null default '',
  stock integer not null default 0,
  package_size text not null default '',
  price numeric not null default 0,
  lead_time text not null default '',
  image text not null default '',
  details text not null default '',
  reference_text text not null default '',
  certificate text not null default '',
  scale_note text not null default '',
  tags text[] not null default '{}',
  translations jsonb not null default '{}'::jsonb check (jsonb_typeof(translations) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists products_catalog_no_idx on public.products (catalog_no);
create index if not exists products_cas_idx on public.products (cas);
create index if not exists products_category_idx on public.products (category);

alter table public.products add column if not exists brand text not null default '';
alter table public.products add column if not exists reference_text text not null default '';
alter table public.products add column if not exists certificate text not null default '';
alter table public.products add column if not exists status text not null default 'published';
alter table public.products add column if not exists deleted_at timestamptz;
alter table public.products add column if not exists translations jsonb not null default '{}'::jsonb check (jsonb_typeof(translations) = 'object');

create index if not exists products_status_idx on public.products (status);
create index if not exists products_deleted_at_idx on public.products (deleted_at);

create table if not exists public.news_articles (
  id text primary key,
  slug text not null unique,
  title text not null,
  category text not null default '公司新闻',
  author text not null default '凯森斯生物',
  source text not null default '凯森斯生物',
  published_at date not null default current_date,
  summary text not null default '',
  content text not null default '',
  cover_image text not null default '',
  views integer not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists news_articles_published_at_idx on public.news_articles (published_at desc);
alter table public.news_articles add column if not exists translations jsonb not null default '{}'::jsonb check (jsonb_typeof(translations) = 'object');

create table if not exists public.info_articles (
  id text primary key,
  slug text not null unique,
  title text not null,
  category text not null default '服务资讯',
  author text not null default '凯森斯生物',
  source text not null default '凯森斯生物',
  published_at date not null default current_date,
  summary text not null default '',
  content text not null default '',
  cover_image text not null default '',
  views integer not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists info_articles_published_at_idx on public.info_articles (published_at desc);
create index if not exists info_articles_category_idx on public.info_articles (category);
alter table public.info_articles add column if not exists translations jsonb not null default '{}'::jsonb check (jsonb_typeof(translations) = 'object');

alter table public.news_articles alter column category set default '公司新闻';
alter table public.news_articles alter column author set default '凯森斯生物';
alter table public.news_articles alter column source set default '凯森斯生物';
alter table public.info_articles alter column category set default '服务资讯';
alter table public.info_articles alter column author set default '凯森斯生物';
alter table public.info_articles alter column source set default '凯森斯生物';

create table if not exists public.site_content (
  id text primary key default 'main',
  "brandName" text not null default '',
  tagline text not null default '',
  "supportPhone" text not null default '',
  "heroTitle" text not null default '',
  "heroDescription" text not null default '',
  "primaryCta" text not null default '',
  notice text not null default '',
  "companyName" text not null default '',
  "contactEmail" text not null default '',
  address text not null default '',
  "aboutTitle" text not null default '关于凯森斯生物',
  "aboutDescription" text not null default '凯森斯生物 KASONS 专注于科研试剂、标准品与化学品的产品展示和采购询价服务。',
  "aboutQrImage" text not null default '',
  "aboutPointOneTitle" text not null default '产品资料清晰',
  "aboutPointOneText" text not null default '围绕 CAS、货号、中英文名、规格和详情字段组织产品信息。',
  "aboutPointTwoTitle" text not null default '询价流程明确',
  "aboutPointTwoText" text not null default '客户提交需求后，销售团队可在后台查看并跟进。',
  "aboutPointThreeTitle" text not null default '内容持续维护',
  "aboutPointThreeText" text not null default '后台 CMS 支持产品、新闻、资讯信息和站点页面持续更新。',
  "contactTitle" text not null default '提交需求或联系凯森斯生物',
  "contactDescription" text not null default '如需产品规格、批量供货、交期或替代品确认，可以通过电话、邮箱或询价表单提交需求。',
  "contactQrImage" text not null default '',
  "contactCta" text not null default '前往询价车',
  updated_at timestamptz not null default now()
);

alter table public.site_content add column if not exists "aboutTitle" text not null default '关于凯森斯生物';
alter table public.site_content add column if not exists "aboutDescription" text not null default '凯森斯生物 KASONS 专注于科研试剂、标准品与化学品的产品展示和采购询价服务。';
alter table public.site_content add column if not exists "aboutQrImage" text not null default '';
alter table public.site_content add column if not exists "aboutPointOneTitle" text not null default '产品资料清晰';
alter table public.site_content add column if not exists "aboutPointOneText" text not null default '围绕 CAS、货号、中英文名、规格和详情字段组织产品信息。';
alter table public.site_content add column if not exists "aboutPointTwoTitle" text not null default '询价流程明确';
alter table public.site_content add column if not exists "aboutPointTwoText" text not null default '客户提交需求后，销售团队可在后台查看并跟进。';
alter table public.site_content add column if not exists "aboutPointThreeTitle" text not null default '内容持续维护';
alter table public.site_content add column if not exists "aboutPointThreeText" text not null default '后台 CMS 支持产品、新闻、资讯信息和站点页面持续更新。';
alter table public.site_content add column if not exists "contactTitle" text not null default '提交需求或联系凯森斯生物';
alter table public.site_content add column if not exists "contactDescription" text not null default '如需产品规格、批量供货、交期或替代品确认，可以通过电话、邮箱或询价表单提交需求。';
alter table public.site_content add column if not exists "contactQrImage" text not null default '';
alter table public.site_content add column if not exists "contactCta" text not null default '前往询价车';
alter table public.site_content add column if not exists translations jsonb not null default '{}'::jsonb check (jsonb_typeof(translations) = 'object');

create table if not exists public.quotes (
  id text primary key,
  status text not null default '待处理' check (status in ('待处理', '已报价', '已关闭', '已处理')),
  created_at timestamptz not null default now(),
  customer jsonb not null default '{}'::jsonb,
  lines jsonb not null default '[]'::jsonb,
  sales_note text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.quotes drop constraint if exists quotes_status_check;
alter table public.quotes add constraint quotes_status_check check (status in ('待处理', '已报价', '已关闭', '已处理'));

create index if not exists quotes_created_at_idx on public.quotes (created_at desc);
create index if not exists quotes_status_idx on public.quotes (status);

create table if not exists public.page_views_daily (
  view_date date not null,
  path text not null check (char_length(path) between 1 and 500),
  views bigint not null default 0 check (views >= 0),
  updated_at timestamptz not null default now(),
  primary key (view_date, path)
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_admin_users_updated_at on public.admin_users;
create trigger set_admin_users_updated_at
before update on public.admin_users
for each row execute function public.set_updated_at();

drop trigger if exists set_products_updated_at on public.products;
create trigger set_products_updated_at
before update on public.products
for each row execute function public.set_updated_at();

drop trigger if exists set_news_articles_updated_at on public.news_articles;
create trigger set_news_articles_updated_at
before update on public.news_articles
for each row execute function public.set_updated_at();

drop trigger if exists set_info_articles_updated_at on public.info_articles;
create trigger set_info_articles_updated_at
before update on public.info_articles
for each row execute function public.set_updated_at();

drop trigger if exists set_site_content_updated_at on public.site_content;
create trigger set_site_content_updated_at
before update on public.site_content
for each row execute function public.set_updated_at();

drop trigger if exists set_quotes_updated_at on public.quotes;
create trigger set_quotes_updated_at
before update on public.quotes
for each row execute function public.set_updated_at();

alter table public.products enable row level security;
alter table public.admin_users enable row level security;
alter table public.admin_sessions enable row level security;
alter table public.news_articles enable row level security;
alter table public.info_articles enable row level security;
alter table public.site_content enable row level security;
alter table public.quotes enable row level security;
alter table public.page_views_daily enable row level security;

drop policy if exists "Public read products" on public.products;
drop policy if exists "Public read published news" on public.news_articles;
drop policy if exists "Public read published info" on public.info_articles;
drop policy if exists "Public read site content" on public.site_content;

-- Raw CMS rows contain unpublished translations. Only the server may read them.
-- Public website pages use the server CMS and expose localized, published content.
revoke select on table public.products, public.news_articles, public.info_articles, public.site_content
  from public, anon, authenticated;
grant select on table public.products, public.news_articles, public.info_articles, public.site_content
  to service_role;

revoke all on table public.admin_users, public.admin_sessions from public, anon, authenticated;
grant all on table public.admin_users, public.admin_sessions to service_role;

revoke all on table public.page_views_daily from public, anon, authenticated;
grant select, insert, update on table public.page_views_daily to service_role;

create or replace function public.authenticate_admin(p_email text, p_password text)
returns table (id uuid, email text)
language sql
security invoker
set search_path = ''
as $$
  select users.id, users.email
  from public.admin_users users
  where lower(users.email) = lower(p_email)
    and users.active = true
    and users.password_hash = extensions.crypt(p_password, users.password_hash)
  limit 1;
$$;

create or replace function public.is_admin_session_valid(p_token_hash text)
returns boolean
language sql
security invoker
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_sessions sessions
    join public.admin_users users on users.id = sessions.user_id
    where sessions.token_hash = p_token_hash
      and sessions.expires_at > now()
      and users.active = true
  );
$$;

revoke all on function public.authenticate_admin(text, text) from public, anon, authenticated;
revoke all on function public.is_admin_session_valid(text) from public, anon, authenticated;
grant execute on function public.authenticate_admin(text, text) to service_role;
grant execute on function public.is_admin_session_valid(text) to service_role;

insert into storage.buckets (id, name, public)
values ('media', 'media', true)
on conflict (id) do update set public = excluded.public;

drop policy if exists "Public read media" on storage.objects;
create policy "Public read media"
on storage.objects for select
using (bucket_id = 'media');
