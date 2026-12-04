import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { testLoader } from './ts-test-loader.mjs';

const load = testLoader();
const { normalizeProductPriority, compareProductPriority, sortProductsByPriority } = load('lib/product-priority.ts');

function publicBrowser(query = '', locale = 'en') {
  return testLoader({
    react: { ...React, useMemo: fn => fn(), useId: () => 'catalog-test' },
    'next/navigation': { useSearchParams: () => new URLSearchParams(query) },
    '@/components/LocaleLink': { __esModule: true, default: props => React.createElement('a', props) },
    './LanguageProvider': { useLanguage: () => ({ locale, t: (zh,en) => locale === 'en' ? en : zh }) }
  })('components/ProductBrowser.tsx').ProductBrowser;
}

test('public catalog paginates 20 cards after global priority ordering and keeps filters in crawlable links', () => {
  const products = Array.from({ length: 65 }, (_,i) => ({ id: `item-${65-i}`, sku: `SKU-${65-i}`, nameEn: `Chemical ${65-i}`, category: 'Reagents', tags: [], priority: 65-i }));
  const first = renderToStaticMarkup(publicBrowser()({ products }));
  assert.equal((first.match(/class="product-card"/g) || []).length, 20);
  assert.ok(first.indexOf('href="/products/item-1"') < first.indexOf('href="/products/item-20"'));
  assert.doesNotMatch(first, /href="\/products\/item-21"/);
  assert.match(first, /href="\?page=2#products" rel="next"/);
  assert.ok(first.indexOf('product-list-pagination') > first.indexOf('href="/products/item-20"'));
  const second = renderToStaticMarkup(publicBrowser('page=2&q=Chemical&category=Reagents')({ products }));
  assert.equal((second.match(/class="product-card"/g) || []).length, 20);
  assert.match(second, /href="\/products\/item-21"/);
  assert.match(second, /href="\?page=3&amp;q=Chemical&amp;category=Reagents#products" rel="next"/);
  const last = renderToStaticMarkup(publicBrowser('page=4', 'zh')({ products }));
  assert.equal((last.match(/class="product-card"/g) || []).length, 5);
  assert.match(last, /第 4 \/ 4 页/);
  const filtered = renderToStaticMarkup(publicBrowser('q=Chemical+2&page=1')({ products }));
  assert.equal((filtered.match(/class="product-card"/g) || []).length, 11);
});

test('catalog page parsing is bounded and first-page links reset pagination without losing filters', () => {
  const { productPageNumber, productPagePath, paginateProducts } = load('lib/product-pagination.ts');
  for (const value of ['0', '-2', 'NaN', '2.3', '1e3', '999999999999999999999999', null]) assert.equal(productPageNumber(value), 1);
  assert.equal(paginateProducts([1,2], '999').page, 1);
  assert.equal(productPagePath('/products', '2'), '/products?page=2');
  assert.equal(productPagePath('/products', '1'), '/products');
  const Browser = publicBrowser('page=3&q=old');
  const tree = Browser({ products: [{ id: 'one', nameEn: 'old', category: 'Reagents', tags: [] }] });
  const find = (node, pred) => !node || typeof node !== 'object' ? undefined : Array.isArray(node) ? node.map(n => find(n,pred)).find(Boolean) : pred(node) ? node : find(node.props?.children,pred);
  const originalWindow = global.window;
  let changed;
  global.window = { location: { href: 'https://biochemsyn.com/en/products?page=3&q=old' }, history: { replaceState: (_state,_title,url) => { changed = url; } } };
  try { find(tree, node => node.type === 'select').props.onChange({ target: { value: 'Reagents' } }); } finally { global.window = originalWindow; }
  assert.match(changed, /^\/en\/products\?/);
  assert.match(changed, /q=old/);
  assert.match(changed, /category=Reagents/);
  assert.doesNotMatch(changed, /page=/);
});

test('public catalog metadata gives page 2 its own canonical in both languages', async () => {
  const { generateMetadata } = testLoader({ '@/lib/locale-server': { getLocale: async () => 'en' } })('app/products/page.tsx');
  const meta = await generateMetadata({ searchParams: Promise.resolve({ page: '2' }) });
  assert.equal(meta.alternates.canonical, 'https://biochemsyn.com/en/products?page=2');
  assert.equal(meta.alternates.languages['zh-CN'], 'https://biochemsyn.com/products?page=2');
});

test('recommendations use admin selection, publication, language and shared priority rather than a fixed CAS list', () => {
  const { recommendedProducts } = load('lib/product-recommendations.ts');
  const { publicProductTags } = load('lib/product-tags.ts');
  const base = { id: 'selected', status: 'published', deletedAt: '', tags: ['重点推荐', '明星产品', 'Research'], nameCn: '中文名称', nameEn: 'New chemical', category: 'Reagents', priority: 10 };
  const products = [base,
    { ...base, id: 'first', priority: 1, cas: 'new-cas' },
    { ...base, id: 'regular', tags: ['明星产品'] },
    { ...base, id: 'draft', status: 'draft' },
    { ...base, id: 'deleted', deletedAt: '2026-12-01' },
    { ...base, id: 'chinese-only', priority: 5, translations: { en: { published: false, nameEn: 'Draft translation' } } }
  ];
  assert.deepEqual(recommendedProducts(products, 'zh').map(p => p.id), ['first', 'chinese-only', 'selected']);
  assert.deepEqual(recommendedProducts(products, 'en').map(p => p.id), ['first', 'selected']);
  assert.deepEqual(recommendedProducts([{ ...base, tags: [] }], 'zh'), []);
  assert.deepEqual(publicProductTags(['重点推荐', 'Recommended product', '明星产品', 'Research']), ['Research']);
  assert.deepEqual(recommendedProducts(products, 'en')[0].tags, ['Research']);
});

test('recommendation links display CMS names and hide the entire section when none are selected', () => {
  const { PromotedProductLinks } = testLoader({
    '@/components/LocaleLink': { __esModule: true, default: props => React.createElement('a', props) }
  })('components/PromotedProductLinks.tsx');
  const product = { id: 'new-id', status: 'published', deletedAt: '', nameEn: 'A newly recommended chemical', nameCn: '新的推荐产品', tags: ['重点推荐'], cas: '', category: 'Reagents' };
  const html = renderToStaticMarkup(PromotedProductLinks({ products: [product], locale: 'en' }));
  assert.match(html, /A newly recommended chemical/);
  assert.match(html, /href="\/products\/new-id"/);
  assert.doesNotMatch(html, /重点推荐| · CAS /);
  assert.equal(PromotedProductLinks({ products: [{ ...product, tags: [] }], locale: 'en' }), null);
});

test('English products use the English-only placeholder and preserve custom photos and Chinese images', () => {
  const { localizeProduct } = load('lib/content-locale.ts');
  const fixture = { nameEn: 'D-Xylose', category: 'Monosaccharides', tags: [], image: '/product-default-kasons.png' };
  for (const image of ['/product-default-kasons.png', '/product-default-kasons.webp?v=3', 'https://biochemsyn.com/product-default-kasons.png', '']) {
    const english = localizeProduct({ ...fixture, image }, 'en');
    assert.equal(english.image, '/product-default-kasons-en.webp');
    assert.equal(localizeProduct(english, 'en').image, '/product-default-kasons-en.webp');
    assert.equal(localizeProduct({ ...fixture, image }, 'zh').image, image);
  }
  assert.equal(localizeProduct({ ...fixture, image: '/custom-structure.png' }, 'en').image, '/custom-structure.png');
  assert.equal(localizeProduct({ ...fixture, translations: { en: { published: true, image: '/english-photo.jpg' } } }, 'en').image, '/english-photo.jpg');
});

test('positive whole priorities sort numerically before blanks without mutating the input', () => {
  for (const value of [0, -1, 1.5, 'oops', true, Infinity, 2147483648]) assert.equal(normalizeProductPriority(value), null);
  assert.equal(normalizeProductPriority('12'), 12);
  const rows = [{ id: 'blank' }, { id: 'ten', priority: 10 }, { id: 'two', priority: 2 }, { id: 'tie', priority: 2 }, { id: 'null', priority: null }];
  assert.deepEqual(sortProductsByPriority(rows).map(p => p.id), ['two', 'tie', 'ten', 'blank', 'null']);
  assert.equal(rows[0].id, 'blank');
  assert.deepEqual([...rows].sort((a,b) => compareProductPriority(a,b,'desc')).map(p => p.id), ['ten', 'two', 'tie', 'blank', 'null']);
});

test('public homepage sorts before the 20-card limit and never displays the priority or internal tag', () => {
  const { ProductBrowser } = testLoader({
    react: { ...React, useMemo: fn => fn(), useId: () => 'priority-test' },
    'next/navigation': { useSearchParams: () => new URLSearchParams() },
    '@/components/LocaleLink': { __esModule: true, default: props => React.createElement('a', props) },
    './LanguageProvider': { useLanguage: () => ({ locale: 'en', t: (_zh,en) => en }) }
  })('components/ProductBrowser.tsx');
  const rows = Array.from({ length: 25 }, (_,i) => ({ id: `item-${i}`, sku: `SKU-${i}`, nameEn: `Chemical ${i}`, tags: ['明星产品'], priority: i === 24 ? 1 : null }));
  const html = renderToStaticMarkup(ProductBrowser({ compact: true, products: rows }));
  assert.equal((html.match(/class="product-card"/g) || []).length, 20);
  assert.ok(html.indexOf('href="/products/item-24"') < html.indexOf('href="/products/item-0"'));
  assert.doesNotMatch(html, /明星产品|优先程度|Priority \(admin/);
});

test('CMS SQL round-trips priority without changing a product identity', async () => {
  let saved;
  const cms = testLoader({
    './db': { hasDatabaseUrl: () => true, dbQuery: async () => [{ id: 'existing', priority: 3 }], dbTransaction: async fn => fn(async (sql, values) => { saved = { sql, values }; return []; }) },
    'next/cache': { unstable_cache: fn => fn, revalidateTag: () => {} }
  })('lib/cms.ts');
  const products = await cms.getProducts();
  assert.equal(products[0].priority, 3);
  await cms.saveProducts([{ ...products[0], priority: 12 }], { merge: true });
  assert.equal(saved.values[0], 'existing');
  assert.equal(saved.values[25], 12);
  assert.match(saved.sql, /priority = excluded.priority/);
});

test('API rejects invalid priorities before writing and saves valid priorities', async () => {
  let written;
  const { PUT } = testLoader({
    '@/lib/adminAuth': { adminDenied: async () => null },
    '@/lib/cms': { saveProducts: async products => { written = products; }, getCategoryTree: async () => [] },
    'next/cache': { revalidatePath: () => {} }
  })('app/api/admin/products/route.ts');
  const request = priority => new Request('https://example.test/api/admin/products', { method: 'PUT', body: JSON.stringify({ merge: true, products: [{ id: 'existing', nameEn: 'D-Xylose', priority }] }) });
  assert.equal((await PUT(request(-2))).status, 400);
  assert.equal(written, undefined);
  assert.equal((await PUT(request(2))).status, 200);
  assert.equal(written[0].priority, 2);
  assert.equal((await PUT(request(null))).status, 200);
  assert.equal(written[0].priority, null);
});
