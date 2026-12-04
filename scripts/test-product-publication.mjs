import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { testLoader } from './ts-test-loader.mjs';

const load = testLoader();
const { englishTranslationFor, bilingualProductErrors, withBilingualPublication } = load('lib/product-publication.ts');
const fixture = (overrides = {}) => ({
  id: 'bilingual-test', catalogNo: 'TEST001', sku: 'TEST001', status: 'draft', deletedAt: '',
  nameCn: '木糖', nameEn: 'D-Xylose', category: '单糖', cas: '58-86-6', formula: 'C5H10O5',
  molecularWeight: '150.13', image: '/product-default-kasons.png', tags: [], details: '原有中文内容',
  translations: { en: { nameEn: 'D-Xylose', category: 'Monosaccharides', details: 'Original English copy', published: false } },
  ...overrides
});

function editorDriver(product, { mode = 'detail', products = [product], selectedIds = [] } = {}) {
  const states = [];
  const downloads = [];
  const effects = [];
  let cursor = 0;
  const mockReact = {
    ...React,
    useEffect: (effect) => { effects.push(effect); },
    useMemo: (fn) => fn(), useRef: (value) => ({ current: value }),
    useState: (initial) => {
      const index = cursor++;
      if (!(index in states)) states[index] = index === 1 ? (mode === 'detail' ? product.id : '') : index === 2 ? mode : index === 8 ? selectedIds : typeof initial === 'function' ? initial() : initial;
      return [states[index], (value) => { states[index] = typeof value === 'function' ? value(states[index]) : value; }];
    }
  };
  const { ProductEditor } = testLoader({
    react: mockReact,
    '@/components/admin-language': {
      useAdminLanguage: () => ({ locale: 'zh', t: (text) => text }),
      contentErrorMessage: async (response) => (await response.json()).error
    },
    '@/components/LanguageProvider': { useLanguage: () => ({ locale: 'zh', t: (zh) => zh }) },
    '@/lib/product-export': { downloadProductExport: async (products, scope, columns) => { downloads.push({ products, scope, columns }); } }
  })('components/ProductEditor.tsx');
  return { states, downloads, effects, render: () => { cursor = 0; return ProductEditor({ initialProducts: products }); } };
}

function findNode(tree, predicate) {
  if (!tree || typeof tree !== 'object') return undefined;
  if (Array.isArray(tree)) return tree.map((node) => findNode(node, predicate)).find(Boolean);
  if (predicate(tree)) return tree;
  return findNode(tree.props?.children, predicate);
}
const button = (tree, text) => findNode(tree, (node) => node.type === 'button' && node.props.children === text);

test('export menu closes outside, on Escape and after choosing export; listeners are cleaned up', async () => {
  const driver = editorDriver(fixture(), { mode: 'grid' });
  const tree = driver.render();
  const menuNode = findNode(tree, node => node.type === 'details' && node.props.className === 'product-export-menu');
  const previous = { document: global.document, Node: global.Node };
  const listeners = new Map();
  class FakeNode {}
  const inside = new FakeNode(), outside = new FakeNode();
  let focused = false;
  const menu = { open: true, contains: target => target === inside, querySelector: () => ({ focus: () => { focused = true; } }) };
  menuNode.props.ref.current = menu;
  global.Node = FakeNode;
  global.document = { addEventListener: (name, listener) => listeners.set(name, listener), removeEventListener: (name, listener) => { assert.equal(listeners.get(name), listener); listeners.delete(name); } };
  try {
    const cleanup = driver.effects[0]();
    listeners.get('pointerdown')({ target: inside });
    assert.equal(menu.open, true);
    listeners.get('pointerdown')({ target: outside });
    assert.equal(menu.open, false);
    menu.open = true;
    listeners.get('keydown')({ key: 'Escape' });
    assert.equal(menu.open, false);
    assert.equal(focused, true);
    menu.open = true;
    const exportButton = findNode(tree, node => node.type === 'button' && node.props.children?.[0] === '导出当前筛选结果（所有页）');
    await exportButton.props.onClick();
    assert.equal(menu.open, false);
    assert.equal(driver.downloads.length, 1);
    cleanup();
    assert.equal(listeners.size, 0);
  } finally {
    global.document = previous.document;
    global.Node = previous.Node;
  }
});

test('exports all records or all filtered pages, applying visible column selection to both scopes', async () => {
  const products = Array.from({ length: 65 }, (_,i) => fixture({ id: `p-${i+1}`, category: i < 40 ? '单糖' : '其他', priority: i+1 }));
  products.push(fixture({ id: 'deleted', deletedAt: '2026-12-01', priority: 999 }));
  const driver = editorDriver(products[0], { mode: 'grid', products });
  const exportButton = (tree, scope) => findNode(tree, node => node.type === 'button' && Array.isArray(node.props.children) && node.props.children[0] === (scope === 'all' ? '导出全部产品（含已删除）' : '导出当前筛选结果（所有页）'));
  button(driver.render(), '下一页').props.onClick();
  await exportButton(driver.render(), 'filtered').props.onClick();
  assert.equal(driver.downloads[0].products.length, 65);
  const filter = findNode(driver.render(), node => node.type === 'select' && node.props.children?.[0]?.props.children === '全部分类');
  filter.props.onChange({ target: { value: 'c:monosaccharides-basic' } });
  button(driver.render(), '隐藏全部列').props.onClick();
  await exportButton(driver.render(), 'filtered').props.onClick();
  assert.equal(driver.downloads.length, 1, 'no visible columns must prevent export');
  const casColumn = findNode(driver.render(), node => node.type === 'label' && node.props.children?.[1]?.props?.children === 'CAS 号');
  casColumn.props.children[0].props.onChange({ target: { checked: true } });
  await exportButton(driver.render(), 'filtered').props.onClick();
  assert.equal(driver.downloads[1].scope, 'filtered');
  assert.equal(driver.downloads[1].products.length, 40);
  assert.equal(driver.downloads[1].products[39].id, 'p-40');
  assert.equal(driver.downloads[1].products[0].cas, products[0].cas);
  assert.deepEqual(driver.downloads[1].columns, [{ key: 'cas', label: 'CAS 号' }]);
  await exportButton(driver.render(), 'all').props.onClick();
  assert.equal(driver.downloads[2].scope, 'all');
  assert.equal(driver.downloads[2].products.length, 66);
  assert.ok(driver.downloads[2].products.some(p => p.id === 'deleted'));
  assert.deepEqual(driver.downloads[2].columns, [{ key: 'cas', label: 'CAS 号' }]);
});

test('admin paginates after sorting, selects only the current page, resets on search and saves all records', async () => {
  const products = Array.from({ length: 65 }, (_, index) => {
    const number = 65 - index;
    return fixture({ id: `p-${number}`, catalogNo: `TEST${String(number).padStart(3, '0')}`, priority: number, cas: `CAS-${number}` });
  });
  const driver = editorDriver(products[0], { mode: 'grid', products });
  const rows = tree => findNode(tree, node => node.type === 'tbody').props.children;
  let tree = driver.render();
  assert.equal(rows(tree).length, 30);
  assert.equal(rows(tree)[0].key, 'p-1');
  findNode(tree, node => node.type === 'input' && node.props['aria-label'] === '选择本页产品').props.onChange({ target: { checked: true } });
  assert.equal(driver.states[8].length, 30);
  button(driver.render(), '下一页').props.onClick();
  tree = driver.render();
  assert.equal(rows(tree).length, 30);
  assert.equal(rows(tree)[0].key, 'p-31');
  assert.equal(findNode(tree, node => node.props?.['aria-label'] === '选择本页产品').props.checked, false);
  findNode(tree, node => node.props?.['aria-label'] === '选择本页产品').props.onChange({ target: { checked: true } });
  assert.equal(driver.states[8].length, 60);
  button(driver.render(), '末页').props.onClick();
  tree = driver.render();
  assert.equal(rows(tree).length, 5);
  assert.equal(rows(tree)[0].key, 'p-61');
  const originalFetch = global.fetch;
  let saved;
  global.fetch = async (_url, options) => { saved = JSON.parse(options.body); return new Response('{}'); };
  try { await button(tree, '保存全部').props.onClick(); } finally { global.fetch = originalFetch; }
  assert.equal(saved.products.length, 65);
  const search = findNode(driver.render(), node => node.type === 'input' && node.props.type === 'search');
  search.props.onChange({ target: { value: 'CAS-1' } });
  tree = driver.render();
  assert.equal(rows(tree).length, 11);
  assert.equal(findNode(tree, node => node.props?.['aria-label'] === '产品页码').props.value, 1);
  assert.equal(driver.states[8].length, 0);
  button(tree, '清除筛选').props.onClick();
  assert.equal(rows(driver.render()).length, 30);
});

test('column selection hides only display cells and preserves all product data and actions', async () => {
  const product = fixture({ priority: 3 });
  const driver = editorDriver(product, { mode: 'grid' });
  let tree = driver.render();
  const picker = findNode(tree, node => node.type === 'details' && node.props.className === 'product-column-picker');
  const columnLabel = findNode(picker, node => node.type === 'label' && node.props.children?.[1]?.props.children === 'CAS 号');
  columnLabel.props.children[0].props.onChange({ target: { checked: false } });
  tree = driver.render();
  const table = findNode(tree, node => node.type === 'table');
  assert.doesNotMatch(renderToStaticMarkup(table), /CAS 号/);
  assert.equal(driver.states[0][0].cas, product.cas);
  button(tree, '隐藏全部列').props.onClick();
  tree = driver.render();
  assert.ok(button(tree, '详情'));
  assert.equal(findNode(tree, node => node.type === 'tr' && node.key === product.id).props.children[2].length, 0);
  button(tree, '显示全部列').props.onClick();
  assert.match(renderToStaticMarkup(findNode(driver.render(), node => node.type === 'table')), /CAS 号/);
  const originalFetch = global.fetch;
  let saved;
  global.fetch = async (_url, options) => { saved = JSON.parse(options.body); return new Response('{}'); };
  try { await button(driver.render(), '保存全部').props.onClick(); } finally { global.fetch = originalFetch; }
  assert.equal(saved.products[0].cas, product.cas);
  assert.equal(saved.products[0].details, product.details);
});

test('choosing a subcategory sets the Chinese and English category together and persists them', async () => {
  const first = fixture();
  const driver = editorDriver(first, { products: [first, fixture({ id: 'other' })] });
  const picker = tree => findNode(tree, node => typeof node.props?.onSelect === 'function');
  assert.equal(picker(driver.render()).props.category, '单糖');
  picker(driver.render()).props.onSelect(['udp-sugars']);
  assert.equal(driver.states[0][0].category, 'UDP-糖');
  assert.equal(driver.states[0][0].translations.en.category, 'UDP-Sugars');
  assert.equal(driver.states[0][0].translations.en.nameEn, 'D-Xylose');
  assert.equal(driver.states[0][1].category, '单糖', 'other products are untouched');
  picker(driver.render()).props.onSelect(['not-a-category']);
  assert.equal(driver.states[0][0].category, '', 'unknown subcategories are ignored; nothing valid clears the category');
  picker(driver.render()).props.onSelect(['udp-sugars', 'gdp-sugars']);
  assert.equal(driver.states[0][0].category, 'UDP-糖');
  assert.deepEqual(driver.states[0][0].translations.extraCategories, ['gdp-sugars']);
  assert.deepEqual(picker(driver.render()).props.extraCategories, ['gdp-sugars']);
  picker(driver.render()).props.onSelect(['udp-sugars']);
  assert.equal(driver.states[0][0].category, 'UDP-糖');
  const englishCategory = findNode(driver.render(), node => node.props?.['data-product-field'] === 'category').props.children[1];
  const englishPicker = findNode(englishCategory, node => typeof node.props?.onSelect === 'function');
  assert.equal(englishPicker.props.locale, 'en');
  englishPicker.props.onSelect(['udp-sugars', 'gdp-sugars']);
  assert.deepEqual(driver.states[0][0].translations.extraCategories, ['gdp-sugars']);
  assert.equal(driver.states[0][0].translations.en.category, 'UDP-Sugars, GDP-Sugars');
  driver.render();
  picker(driver.render()).props.onSelect(['udp-sugars']);
  const originalFetch = global.fetch;
  let saved;
  global.fetch = async (_url, options) => { saved = JSON.parse(options.body); return new Response('{}'); };
  try { await button(driver.render(), '保存中英文草稿').props.onClick(); } finally { global.fetch = originalFetch; }
  assert.equal(saved.products[0].translations.en.category, 'UDP-Sugars');
  assert.equal(saved.products[0].category, 'UDP-糖');
});

test('bulk category assignment applies to the selected products only', () => {
  const a = fixture({ id: 'a' }), b = fixture({ id: 'b' }), c = fixture({ id: 'c' });
  const driver = editorDriver(a, { mode: 'grid', products: [a, b, c], selectedIds: ['a', 'c'] });
  const select = findNode(driver.render(), node => node.type === 'select' && node.props.value === '' && typeof node.props.onChange === 'function' && /批量设置分类/.test(JSON.stringify(node.props.children)));
  select.props.onChange({ target: { value: 'gdp-sugars' } });
  assert.deepEqual(driver.states[0].map(item => item.category), ['GDP-糖', '单糖', 'GDP-糖']);
  assert.equal(driver.states[0][2].translations.en.category, 'GDP-Sugars');
});

test('each translated field occupies one paired row and English uses plain text controls', async () => {
  const originalDetails = '<p>First paragraph &amp; research.</p><p>C<sub>6</sub>H<sub>12</sub>O<sub>6</sub></p>';
  const product = fixture({ translations: { en: { nameEn: 'D-Xylose', category: 'Monosaccharides', details: originalDetails, published: false } } });
  const driver = editorDriver(product);
  let tree = driver.render();
  for (const key of ['nameEn', 'category', 'brand', 'synonyms', 'purity', 'packageSize', 'leadTime', 'image', 'tags', 'details', 'references', 'certificate', 'scaleNote']) {
    const row = findNode(tree, node => node.props?.['data-product-field'] === key);
    assert.equal(row.props.children[0].props.lang, 'zh-CN');
    assert.equal(row.props.children[1].props.lang, 'en');
  }
  const englishRow = findNode(tree, node => node.props?.['data-product-field'] === 'details');
  const textarea = findNode(englishRow.props.children[1], node => node.type === 'textarea');
  assert.equal(textarea.props.value, 'First paragraph & research.\nC6H12O6');
  assert.equal(findNode(tree, node => node.props?.contentEditable), undefined);
  let saved;
  const originalFetch = global.fetch;
  global.fetch = async (_url, options) => { saved = JSON.parse(options.body); return new Response('{}'); };
  try {
    await button(tree, '保存中英文草稿').props.onClick();
    assert.equal(saved.products[0].translations.en.details, originalDetails, 'untouched legacy HTML is preserved');
    textarea.props.onChange({ target: { value: 'Updated plain text\nSecond paragraph' } });
    tree = driver.render();
    await button(tree, '保存中英文草稿').props.onClick();
    assert.equal(saved.products[0].translations.en.details, 'Updated plain text\nSecond paragraph');
  } finally { global.fetch = originalFetch; }
});

test('recommended checkbox saves independently of the featured tag and shared priority', async () => {
  const product = fixture({ tags: ['明星产品'], priority: 12 });
  const driver = editorDriver(product);
  const checkbox = tree => findNode(tree, node => node.type === 'label' && Array.isArray(node.props.children) && node.props.children.some(child => child?.props?.children === '重点推荐（显示在首页及产品页推荐区）')).props.children[0];
  checkbox(driver.render()).props.onChange({ target: { checked: true } });
  let saved;
  const originalFetch = global.fetch;
  global.fetch = async (_url, options) => { saved = JSON.parse(options.body); return new Response('{}'); };
  try {
    await button(driver.render(), '保存中英文草稿').props.onClick();
    assert.deepEqual(saved.products[0].tags, ['明星产品', '重点推荐']);
    assert.equal(saved.products[0].priority, 12);
    checkbox(driver.render()).props.onChange({ target: { checked: false } });
    await button(driver.render(), '保存中英文草稿').props.onClick();
    assert.deepEqual(saved.products[0].tags, ['明星产品']);
  } finally { global.fetch = originalFetch; }
});

test('admin can edit shared priorities in the list, save them and sort numerically', async () => {
  const product = fixture({ priority: 10 });
  const driver = editorDriver(product, { mode: 'grid', products: [product, fixture({ id: 'second', catalogNo: 'TEST002', priority: 2 })] });
  let tree = driver.render();
  let html = renderToStaticMarkup(tree);
  assert.ok(html.indexOf('TEST002 priority') === -1);
  assert.ok(html.indexOf('TEST002 优先程度') < html.indexOf('TEST001 优先程度'));
  const input = findNode(tree, node => node.type === 'input' && node.props['aria-label'] === 'TEST001 优先程度');
  input.props.onChange({ target: { value: '1' } });
  tree = driver.render();
  html = renderToStaticMarkup(tree);
  assert.ok(html.indexOf('TEST001 优先程度') < html.indexOf('TEST002 优先程度'));
  const originalFetch = global.fetch;
  let saved;
  global.fetch = async (_url, options) => { saved = JSON.parse(options.body); return new Response('{}'); };
  try { await button(tree, '保存全部').props.onClick(); } finally { global.fetch = originalFetch; }
  assert.equal(saved.products.find(p => p.id === product.id).priority, 1);
  assert.equal(saved.products.find(p => p.id === 'second').priority, 2);
});

test('publication changes both flags together without dropping either language or shared identity', () => {
  const published = withBilingualPublication(fixture(), 'published');
  assert.equal(published.status, 'published');
  assert.equal(published.translations.en.published, true);
  assert.equal(published.details, '原有中文内容');
  assert.equal(published.translations.en.details, 'Original English copy');
  assert.equal(published.cas, '58-86-6');
  assert.equal(published.formula, 'C5H10O5');
  assert.equal(published.translations.en.molecularWeight, published.molecularWeight);
  const draft = withBilingualPublication(published, 'draft');
  assert.equal(draft.status, 'draft');
  assert.equal(draft.translations.en.published, false);
  assert.equal(draft.translations.en.details, published.translations.en.details);
});

test('missing English fields block joint publication but allow saving a draft', () => {
  const incomplete = fixture({ translations: { en: { nameEn: '', category: '' } } });
  assert.equal(englishTranslationFor(incomplete).nameEn, '', 'explicitly cleared names must remain empty');
  assert.equal(englishTranslationFor(incomplete).category, '');
  assert.deepEqual(bilingualProductErrors(incomplete), ['englishName', 'englishCategory']);
  assert.throws(() => withBilingualPublication(incomplete, 'published'));
  assert.equal(withBilingualPublication(incomplete, 'draft').translations.en.published, false);
  assert.ok(bilingualProductErrors(fixture({ image: '', catalogNo: '', sku: '' })).includes('image'));
  assert.ok(bilingualProductErrors(fixture({ translations: { en: { nameEn: '中文名称', category: '单糖' } } })).includes('englishName'));
});

test('detail form renders both language columns and one set of shared fields with no language tabs', () => {
  const driver = editorDriver(fixture());
  const html = renderToStaticMarkup(driver.render());
  assert.ok(html.indexOf('product-chinese-heading') < html.indexOf('product-english-heading'));
  assert.match(html, /bilingual-product-columns/);
  assert.equal((html.match(/>CAS 号<\/span>/g) || []).length, 1);
  assert.equal((html.match(/>分子式<\/span>/g) || []).length, 1);
  assert.doesNotMatch(html, /编辑内容语言|中文发布状态独立维护|保存英文内容/);
  assert.match(html, /发布中英文产品/);
});

test('editing both columns submits one merged product update; failure does not change publication state', async () => {
  const driver = editorDriver(fixture());
  let tree = driver.render();
  const chineseInput = findNode(tree, (node) => node.type === 'textarea' && node.props.value === '原有中文内容');
  chineseInput.props.onChange({ target: { value: '更新后的中文内容' } });
  tree = driver.render();
  const englishEditor = findNode(tree, (node) => node.type === 'textarea' && node.props.value === 'Original English copy');
  englishEditor.props.onChange({ target: { value: 'Updated English content' } });
  tree = driver.render();
  const requests = [];
  const oldFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (_url, options) => { requests.push(JSON.parse(options.body)); return Response.json({ error: 'Save failed' }, { status: 500 }); };
    await button(tree, '发布中英文产品').props.onClick();
    assert.equal(requests.length, 1);
    assert.equal(requests[0].merge, true);
    assert.equal(requests[0].products.length, 1);
    const payload = requests[0].products[0];
    assert.equal(payload.status, 'published');
    assert.equal(payload.translations.en.published, true);
    assert.equal(payload.details, '更新后的中文内容');
    assert.equal(payload.translations.en.details, 'Updated English content');
    assert.equal(driver.states[0][0].status, 'draft');
    assert.equal(driver.states[0][0].translations.en.published, false);
    globalThis.fetch = async () => Response.json({ ok: true });
    await button(driver.render(), '发布中英文产品').props.onClick();
    assert.equal(driver.states[0][0].status, 'published');
    assert.equal(driver.states[0][0].translations.en.published, true);
  } finally { globalThis.fetch = oldFetch; }
});

test('incomplete editor publishes neither version and can still save both columns as a draft', async () => {
  const driver = editorDriver(fixture({ translations: { en: { nameEn: '', category: '', details: 'Unfinished English copy' } } }));
  const requests = [];
  const oldFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (_url, options) => { requests.push(JSON.parse(options.body)); return Response.json({ ok: true }); };
    await button(driver.render(), '发布中英文产品').props.onClick();
    assert.equal(requests.length, 0);
    await button(driver.render(), '保存中英文草稿').props.onClick();
    assert.equal(requests.length, 1);
    assert.equal(requests[0].products[0].status, 'draft');
    assert.equal(requests[0].products[0].translations.en.published, false);
    assert.equal(requests[0].products[0].translations.en.details, 'Unfinished English copy');
  } finally { globalThis.fetch = oldFetch; }
});

test('API saves both language fields in one call and rejects an incomplete English publication before writing', async () => {
  const writes = [];
  const { PUT } = testLoader({
    '@/lib/adminAuth': { requireAdmin: async () => {}, adminDenied: async () => null },
    '@/lib/cms': { saveProducts: async (...args) => { writes.push(args); }, getCategoryTree: async () => load('lib/category-tree.ts').defaultCategoryTree },
    'next/cache': { revalidatePath() {} }
  })('app/api/admin/products/route.ts');
  const makeRequest = (value) => new Request('https://biochemsyn.com/api/admin/products', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ products: [value], merge: true })
  });
  const published = withBilingualPublication(fixture(), 'published');
  assert.equal((await PUT(makeRequest(published))).status, 200);
  assert.equal(writes.length, 1);
  assert.equal(writes[0][1].merge, true);
  assert.equal(writes[0][0][0].details, published.details);
  assert.equal(writes[0][0][0].translations.en.details, published.translations.en.details);
  assert.equal((await PUT(makeRequest({ ...published, category: '未收录分类', translations: { en: { published: true, nameEn: 'D-Xylose', category: '' } } }))).status, 400);
  assert.equal(writes.length, 1);
});

test('batch publication validates every selected record before sending a single bilingual update', async () => {
  const first = fixture();
  const second = fixture({ id: 'second' });
  const untouched = fixture({ id: 'untouched' });
  const requests = [];
  const oldFetch = globalThis.fetch;
  const batchButton = (tree) => findNode(tree, (node) => node.type === 'button' && Array.isArray(node.props.children) && node.props.children[0] === '批量发布中英文');
  try {
    globalThis.fetch = async (_url, options) => { requests.push(JSON.parse(options.body)); return Response.json({ ok: true }); };
    const valid = editorDriver(first, { mode: 'grid', products: [first, second, untouched], selectedIds: [first.id, second.id] });
    await batchButton(valid.render()).props.onClick();
    assert.equal(requests.length, 1);
    assert.equal(requests[0].merge, true);
    assert.equal(requests[0].products.length, 2);
    assert.ok(requests[0].products.every((product) => product.status === 'published' && product.translations.en.published));
    assert.equal(valid.states[0].find((product) => product.id === 'untouched').status, 'draft');
    const incomplete = fixture({ id: 'incomplete', category: '未收录分类', translations: { en: { nameEn: 'D-Xylose', category: '' } } });
    const invalid = editorDriver(first, { mode: 'grid', products: [first, incomplete], selectedIds: [first.id, incomplete.id] });
    await batchButton(invalid.render()).props.onClick();
    assert.equal(requests.length, 1, 'one invalid selected product prevents any batch write');
    assert.equal(invalid.states[1], 'incomplete');
    assert.equal(invalid.states[2], 'detail');
    assert.ok(invalid.states[0].every((product) => product.status === 'draft'));
  } finally { globalThis.fetch = oldFetch; }
});
