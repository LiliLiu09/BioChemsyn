# BioChemSyn / KASONS

The BioChemSyn / KASONS B2B website for research chemicals and biochemical products. It includes a bilingual public website, product and article search, quotation workflows, a content management system, database-backed administrator authentication, and website analytics.

- Production website: `https://biochemsyn.com`
- Admin login: `https://biochemsyn.com/admin/login`
- GitHub: `https://github.com/LiliLiu09/BioChemsyn`

## Features

### Public website

- Chinese and English language switching, with English routes under `/en`
- Product catalog and category browsing
- Search by CAS number, catalog number, product name, or synonym
- Product, news, and information article detail pages
- Quotation cart and quotation request form
- Quotation notification emails through Resend
- Responsive layouts and SEO metadata

### Admin CMS

- Homepage, About Us, and Contact Us content management
- Product creation, Excel/CSV import, drafts, bulk publishing, soft deletion, restoration, filtering, and sorting
- Bilingual news and information article management
- Quotation status and sales-note management
- Database-backed administrator accounts with password hashing
- Daily, 7-day, and 30-day traffic summaries and popular-page reports

## Technology stack

- Next.js 15 App Router
- React 19 and TypeScript
- Supabase Postgres, Storage, and Row Level Security
- Resend email delivery
- AWS Lightsail, Nginx, systemd, and Let's Encrypt
- Vercel as an optional deployment environment

## Project structure

```text
app/                    Next.js pages and API routes
components/             Public and admin UI components
data/                   Local JSON fallback data
lib/                    CMS, database, authentication, email, and i18n logic
public/                 Static assets
scripts/                Database and data-migration scripts
supabase/               Database schema and migration SQL
middleware.ts           Chinese and English route handling
```

## Environment variables

Copy `.env.example` to `.env.local` and enter the real values. Never commit `.env.local`, database passwords, the Supabase service-role key, or the Resend API key.

```env
NEXT_PUBLIC_SITE_URL=https://biochemsyn.com
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
DATABASE_URL=
DATABASE_CA_CERT=
SALES_EMAIL=support@biochemsyn.com
RESEND_API_KEY=
MAIL_FROM="KASONS Biochemicals <support@biochemsyn.com>"
```

Notes:

- `NEXT_PUBLIC_*` values are exposed to the browser and must contain public configuration only.
- `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, and `RESEND_API_KEY` are server-only secrets.
- `DATABASE_URL` is used for direct Postgres access, database scripts, and efficient server-side queries.
- `SUPABASE_SERVICE_ROLE_KEY` is used for CMS writes and Storage uploads.
- Verify `biochemsyn.com` in Resend before sending from `support@biochemsyn.com`.

## Local development

Requirements: Node.js 20 or later and npm.

```powershell
cd D:\chem-b2b-next
npm install
npm run dev
```

Open:

- Website: `http://localhost:3000`
- Admin: `http://localhost:3000/admin/login`

Common commands:

```powershell
npm run dev              # Start the development server
npm run build            # Build for production and run type validation
npm run start            # Start the production build
npm run db:apply-schema  # Apply supabase/schema.sql through DATABASE_URL
npm run db:migrate-json  # Migrate local JSON data to Supabase
```

## Supabase database

Primary tables:

- `products`
- `news_articles`
- `info_articles`
- `site_content`
- `quotes`
- `admin_users`
- `admin_sessions`
- `page_views_daily`

For a new environment, configure `DATABASE_URL` and run:

```powershell
npm run db:apply-schema
```

For an existing environment, run the required migrations in the Supabase SQL Editor. Each migration normally needs to be applied only once:

```text
supabase/product-status-migration.sql
supabase/bilingual-content-migration.sql
supabase/admin-auth-migration.sql
supabase/page-views-migration.sql
```

`schema.sql` contains the complete database structure. The migration files upgrade an existing database. Do not rerun migrations during every deployment.

## Administrator accounts

There is no public administrator registration page. Administrator email addresses and hashed passwords are stored in the database; plaintext passwords are never stored in the source code.

Create or update an administrator in the Supabase SQL Editor:

```sql
insert into public.admin_users (email, password_hash)
values (
  'your-admin@example.com',
  extensions.crypt('replace-with-a-strong-password', extensions.gen_salt('bf', 12))
)
on conflict ((lower(email))) do update
set password_hash = excluded.password_hash,
    active = true,
    updated_at = now();
```

After changing a password, invalidate that administrator's existing sessions:

```sql
delete from public.admin_sessions
where user_id = (
  select id
  from public.admin_users
  where lower(email) = lower('your-admin@example.com')
);
```

Unauthenticated requests to `/admin` or any protected admin page are redirected to `/admin/login`.

## Page-view analytics and database egress optimization

- `PageViewTracker` counts approved public pages only; admin and API routes are excluded.
- Repeated visits to the same path from the same browser within a short interval are deduplicated.
- Data is aggregated by normalized path and Australia/Perth date in `page_views_daily`. Visitor IP addresses are not stored.
- The admin analytics page is available at `/admin/analytics`.
- Public products, news, information articles, and site content use server-side caching with tag-based invalidation after admin saves.
- List pages select only required fields, detail pages query by ID or slug, and search results are bounded to reduce Supabase Shared Pooler Egress.

Before deploying analytics, confirm that this migration has been applied:

```text
supabase/page-views-migration.sql
```

## Redeploying on AWS Lightsail

Server project directory:

```text
/var/www/biochemsyn/BioChemsyn
```

Connect to the server over SSH and run:

```bash
cd /var/www/biochemsyn/BioChemsyn

# Check for local server changes before pulling
git status --short

# Continue only when the previous command prints nothing
git pull --ff-only origin main
npm install
npm run build

# Restart the service only after a successful build
sudo systemctl restart biochemsyn
sudo systemctl status biochemsyn --no-pager

# Verify the Node service and the public HTTPS endpoint
curl -I http://127.0.0.1:3000
curl -I https://biochemsyn.com
```

Routine deployments do not require rebooting the Lightsail instance.

If `biochemsyn.service` does not exist, locate the actual service name:

```bash
sudo systemctl list-units --type=service --all | grep -Ei 'biochem|next|node'
```

Inspect application or Nginx logs:

```bash
sudo journalctl -u biochemsyn -n 100 --no-pager
sudo nginx -t
sudo tail -n 100 /var/log/nginx/error.log
```

## Domain and HTTPS

Recommended GoDaddy DNS records:

```text
A      @      <Lightsail static public IP>
CNAME  www    biochemsyn.com
```

Attach a static IP to the Lightsail instance so that the public IP does not change after a restart. Allow inbound TCP traffic on ports `80` and `443`.

The Nginx site configuration must include both hostnames:

```nginx
server_name biochemsyn.com www.biochemsyn.com;
```

Validate Nginx, then request or reinstall the certificate:

```bash
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d biochemsyn.com -d www.biochemsyn.com
sudo certbot renew --dry-run
```

If Certbot reports `duplicate listen options`, inspect `/etc/nginx/sites-enabled/` for duplicate `listen 443` directives or duplicate enabled sites. Fix the configuration and rerun `sudo nginx -t` before requesting another certificate.

## Resend email delivery

To send quotation emails from `support@biochemsyn.com`:

1. Add and verify `biochemsyn.com` in Resend.
2. Add the Resend DKIM, SPF/MX, and optional DMARC records in GoDaddy.
3. After Resend reports that the domain is verified, set `RESEND_API_KEY`, `MAIL_FROM`, and `SALES_EMAIL`.
4. Restart the application service so the environment variables take effect.

`onboarding@resend.dev` is intended for testing and can normally send only to the Resend account owner's email address.

## Git workflow

```powershell
git status --short --branch
git switch -c codex/feature-name

# Make and validate changes
npm run build

git add <relevant-files>
git commit -m "Describe the change"
git push origin HEAD:main
```

Before committing, confirm that `.env.local`, secrets, temporary spreadsheets, exports, and unrelated changes are not staged. Do not use `git reset --hard` to clean a working directory that may contain important work.

## Deployment checklist

- `npm run build` succeeds.
- Homepage, product, news, information, and search pages load correctly.
- `/en` and English detail pages load correctly.
- Unauthenticated admin requests redirect to the login page.
- Administrators can sign in, save content, and upload images.
- Draft and deleted products are excluded from the public website.
- Quotation requests are stored and notification emails are sent.
- `/admin/analytics` displays page-view data.
- The certificate for `https://biochemsyn.com` is valid and HTTP redirects to HTTPS.

## Troubleshooting

### Search indexing and sitemap updates

- Product, news and resource URLs use their own language-specific canonical URLs. Chinese and published English variants are linked with reciprocal `hreflang` annotations and a Chinese `x-default`.
- `/sitemap.xml` includes only published products and articles, with English URLs included only when their English content is available. Its `lastmod` values come from stored content updates (or an article's original publication date when an update date is unavailable), never the time the sitemap is requested. Static pages without a reliable revision date omit `lastmod`.
- Saving unchanged products or articles preserves their stored update dates. Article saves update individual records instead of recreating the whole table. The existing `updated_at` columns and triggers in `supabase/schema.sql` are used; no additional migration is required for this change.
- Known old navigation aliases redirect to their replacement, preserving `/en` where appropriate. Unknown retired product/article IDs continue to return 404. Do not redirect every missing page to the homepage.
- The old `/api/locale` endpoint remains a 301 redirect for previously discovered URLs. It is allowed in `robots.txt` so Google can follow that redirect. Current language links go straight to `/en/...` or the Chinese URL.
- Footer category links use canonical category pages where available. Product pages link to published products in the same category. Articles show related product links only when a product name or CAS number is present in the article.
- Run `npm run test:seo` for isolated indexing regressions and `npx tsc --noEmit --incremental false` for type checking. These checks do not build or start the website. After an authorized deployment, use `npm run seo:check -- https://biochemsyn.com` for HTTP checks and Search Console's live URL test for selected pages.
- Search Console reports are delayed. Redirects, canonical alternatives and intentionally excluded inquiry-cart pages are not targets for 100% index coverage. Live-test a current URL and inspect its Google-selected canonical before deciding whether a historical warning still needs work.

### Inquiry storage and protection against abuse

- A new inquiry is **inserted on its own** (`addQuote`); existing inquiries are never rewritten or deleted when someone submits the form. The admin page saves only each inquiry's **status and sales note**, matched by inquiry number (`updateQuoteProgress`), so an admin page that has been open for a while cannot remove newer inquiries. Do not reintroduce a "delete everything and re-insert" save.
- `POST /api/quotes` allows 5 submissions per visitor address per 10 minutes, limits field lengths, and keeps quantities to whole numbers from 1 to 100000. `POST /api/admin/login` allows 10 attempts per address (and 30 per account) per 15 minutes. These counters live in the memory of one Node.js process, which matches the single-service Lightsail setup. Behind Nginx, make sure it forwards the real address (`proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`).
- Admin API routes answer **401** when the visitor is not signed in (they used to fail with a 500 error).
- Optional: set `DATABASE_CA_CERT` (the database provider's CA certificate, PEM) so the direct Postgres connection verifies the server certificate. Leave it empty to keep the previous behaviour.
- Run `supabase/quotes-lockdown-migration.sql` once in the Supabase SQL editor to remove the public API roles' table privileges on `quotes` (the website uses the service role and is unaffected).
- `npm run test:quotes` checks the inquiry validation, rate limits, admin sign-in checks and the no-bulk-delete rule without starting the site.

### Homepage content and images

- The homepage heading (`<h1>`) and intro paragraph come from **Homepage title** and **Homepage description** in Admin → Site content, in both languages. Organization and WebSite structured data use the company name, logo and contact email from the same settings.
- Carousel images are WebP files (`public/carousel-*.webp`, about 50-110 KB each instead of 1 MB or more). Keep new banners at 1875 × 492 and export them as WebP (quality about 85); change the `?v=` number in `app/page.tsx` when an image is replaced. The old `.png` files are no longer used by the site and can be deleted.
- `/product-default-kasons.png` (the placeholder stored in existing product records) permanently redirects to the 37 KB `product-default-kasons.webp`.
- `next.config.ts` adds basic security headers and a one-day browser cache for images in `public`.

### Product display priority

Admin **Export** downloads a UTF-8 CSV file containing either all loaded product records (including deleted records) or all rows matching the current filters, across every page and in the current sort order. Both options export only the columns selected under **Display columns**, in their displayed order and current admin language. Hidden columns and translation JSON are omitted. Select at least one visible column before exporting. Current editor values, including unsaved edits, are exported without writing to the database. Rich text fields become readable plain text with paragraph breaks. CSV quotes, commas and newlines are escaped, and a UTF-8 BOM supports Chinese text in Excel. Formula-like values are prefixed with an apostrophe to prevent spreadsheet formula execution. For identifiers with leading zeros, import the CSV into Excel with those columns set to Text rather than relying on automatic type detection.

The public product catalog and category pages display **20 product cards per page**, with pagination below the cards. Filtering is applied to the full catalog before priority ordering and pagination, and changing a search term or category returns to page 1. Page links preserve search/category filters and language, and use crawlable `?page=N` URLs. Paginated catalog pages have their own canonical URL. The compact homepage listing remains limited to 20 cards.

The admin product grid paginates filtered/sorted results in groups of **30**. Search, filters and column sorting reset to page 1. The header checkbox selects only the current page; explicit selections can be retained across pages, with a selected-count message and a clear-selection action. Saving always persists the full product collection or the explicitly selected records, never only the displayed page. **Visible columns** lets admins show/hide each data column without changing stored data; selection and actions remain available. Column choices are retained while moving between the list and detail editor in the current session.

Admins control the **Featured research reagents** links using the **Recommended** checkbox in product details. Save or publish the product to apply. This setting is independent of the internal featured-product flag and uses the shared internal `重点推荐` tag; no additional database column is required. Both languages use the same selection, ordered by priority. Only published, non-deleted products with content available in the current language appear. Names and CAS numbers come from the CMS; if nothing is selected, the recommendation section is hidden. The internal tag is never displayed on public product cards.

English product pages use `/product-default-kasons-en.webp` for the shared company placeholder (English wordmark only). Chinese pages retain the original image. Existing PNG/WebP placeholder references, including versioned and absolute URLs, are handled automatically; custom product photos and English image overrides are preserved. The English asset was created with the built-in image generation tool using the original logo image, with the instruction to remove Chinese lettering and retain only “KASONS BIOCHEMICALS”, the logo and molecular background.

- Admin product management includes an editable **Priority** column and a shared priority field in the bilingual detail form. Save grid edits with **Save all**. Click the column heading to sort numerically; unset values stay last in either direction.
- Priority is a positive whole number: **1 comes first**, followed by 2, 3, and so on. Leave it blank to place the product after all ranked products. Products with equal priority retain their original catalog order.
- Homepage product cards, the product catalog and category/search filters use this order before limiting the homepage to 20 products. Chinese and English share the same value; public cards do not display the number or internal featured tag. Draft/deleted and unavailable English content remain excluded.
- Apply the `product_display_priority` database migration before deploying this code. It adds nullable `public.products.priority`; no product IDs, URLs or publication flags change. Spreadsheet imports recognize `priority`, `优先程度` and `优先级`.

### Bilingual product editing

Both category fields offer existing categories and an **Add and apply** control. English suggestions include saved English categories (including drafts) and known category translations. Adding an English category applies it only to the current product's English content; save or publish the product to persist it. English names are validated, and case-insensitive matches reuse the existing category spelling.

Each translated product field has its own paired row: Chinese on the left, English on the right. Category controls, validation messages and taller text areas expand the whole row so subsequent labels stay aligned. On small phones the two cells stack together for each field. English descriptions use ordinary multiline text areas without a rich-text toolbar. Legacy English HTML is shown as readable plain text; saving an unrelated field preserves the stored original, while editing that English field saves the new plain text.

Product details are edited on one page: Chinese content on the left and English content on the right (stacked on smaller screens). Catalog number, CAS, molecular formula, molecular weight, price, stock and the default image are shared fields at the top.

**Save bilingual draft** saves both columns together and makes both language versions drafts. **Publish both languages** validates the catalog number, image, English name and English category, then saves and publishes both versions in one product update. Optional scientific fields may remain blank. Batch publishing follows the same validation and publishes both versions together. Existing untranslated records are not automatically published by deploying this interface.

Run `npm run test:products` for isolated editor, API, draft and batch-publication regressions without starting the website.

### Finding articles in Admin

News and resource management share a searchable article list. Each entry shows its stored article ID before the title. Search covers IDs, slugs, Chinese and English titles, summaries, visible article body text, categories, authors and sources, including drafts. Multiple space-separated keywords must all match. Articles default to newest publication date first, with an oldest-first option. Sorting uses the article's `publishedAt` field, not its ID, import date or modification date; missing or invalid dates appear last. Search results retain the selected date order. Filtering and sorting change only the sidebar; saving still includes the complete article collection. Run `npm run test:articles` for search, sorting and save regressions without starting the website.

### Admin saves fail

Check `DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, required database migrations, and the Supabase project status.

### Old content remains visible after deployment

Confirm that the server pulled the latest `main`, completed a successful build, and restarted the correct systemd service. Admin saves invalidate the relevant application cache, but an external CDN or browser cache may still need to be refreshed.

### Images work locally but not in production

Do not reference files that exist only on a local computer. Product and article images must either be committed static assets under `public/` or uploaded to Supabase Storage with their public URLs saved in the CMS.

### Supabase Egress is too high

Check whether list pages fetch article bodies or other large fields, whether full tables are repeatedly loaded, whether requests bypass the cache, and whether pages issue repeated requests within a short interval. After deploying the current caching and targeted-query implementation, monitor Shared Pooler Egress during the next billing period.
