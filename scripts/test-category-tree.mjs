import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { categoryTree, categoryPathForProduct, findCategoryNode, productsInNode, countedCategoryTree, validateCategoryTree, slugFromName } = require('../lib/category-tree.ts');

const p = (id, category, categoryKey) => ({ id, category, categoryKey });

test('every category key and slug is unique', () => {
  const slugs = [], keys = [];
  for (const group of categoryTree) { slugs.push(group.slug); for (const child of group.children) { slugs.push(child.slug); keys.push(...child.keys); } }
  assert.equal(new Set(slugs).size, slugs.length);
  assert.equal(new Set(keys).size, keys.length);
});

test('existing flat category URLs keep their slugs', () => {
  for (const slug of ['udp-sugars', 'gdp-sugars', 'cmp-sialic-acids', 'human-milk-oligosaccharides']) assert.ok(findCategoryNode(slug), slug);
});

test('products map to a child by categoryKey, falling back to category', () => {
  assert.equal(categoryPathForProduct(p('1', 'UDP-Sugars', 'UDP-糖')).child.slug, 'udp-sugars');
  assert.equal(categoryPathForProduct(p('2', '糖磷酸酯')).group.slug, 'monosaccharides');
  assert.equal(categoryPathForProduct(p('3', '未知分类')), undefined);
});

test('a group page includes the products of all its children', () => {
  const items = [p('1', '', 'UDP-糖'), p('2', '', '糖核苷酸'), p('3', '', '糖磷酸酯')];
  assert.deepEqual(productsInNode(findCategoryNode('nucleotide-sugars'), items).map((x) => x.id), ['1', '2']);
  assert.deepEqual(productsInNode(findCategoryNode('sugar-phosphates'), items).map((x) => x.id), ['3']);
});

test('counts drop empty branches and report uncategorised products', () => {
  const items = [p('1', '', 'UDP-糖'), p('2', '', 'UDP-糖'), p('3', '', 'GDP-糖'), p('4', '', '糖磷酸酯'), p('5', '', '测试')];
  const { groups, other, total } = countedCategoryTree(items);
  assert.equal(total, 5);
  assert.equal(other, 1);
  assert.deepEqual(groups.map((g) => [g.group.slug, g.count]), [['nucleotide-sugars', 3], ['monosaccharides', 1]]);
  assert.deepEqual(groups[0].children.map((c) => [c.child.slug, c.count]), [['udp-sugars', 2], ['gdp-sugars', 1]]);
});

test('assigning a subcategory sets both languages and the admin filter understands the tree', () => {
  const { withCategoryChild, matchesCategoryFilter } = require('../lib/category-tree.ts');
  const next = withCategoryChild({ category: '', translations: { en: { nameEn: 'X', published: true } } }, 'udp-sugars');
  assert.equal(next.category, 'UDP-糖');
  assert.equal(next.translations.en.category, 'UDP-Sugars');
  assert.equal(next.translations.en.nameEn, 'X');
  assert.equal(categoryPathForProduct(next).child.slug, 'udp-sugars');
  assert.deepEqual(withCategoryChild({ category: 'a' }, 'nope'), { category: 'a' });
  assert.ok(matchesCategoryFilter(next, 'c:udp-sugars'));
  assert.ok(matchesCategoryFilter(next, 'g:nucleotide-sugars'));
  assert.ok(!matchesCategoryFilter(next, 'other'));
  assert.ok(matchesCategoryFilter({ category: '随便' }, 'other'));
});

test('validateCategoryTree accepts the default tree and a newly added subcategory', () => {
  assert.equal(validateCategoryTree(categoryTree).ok, true);
  const next = JSON.parse(JSON.stringify(categoryTree));
  next[0].children.push({ slug: '', nameZh: '新子类', name: 'New Sub Class', keys: [] });
  const result = validateCategoryTree(next);
  assert.equal(result.ok, true);
  const added = result.tree[0].children.at(-1);
  assert.equal(added.slug, 'new-sub-class');
  assert.deepEqual(added.keys, ['新子类']);
});

test('validateCategoryTree rejects bad input', () => {
  assert.equal(validateCategoryTree('x').ok, false);
  const dupSlug = [{ slug: 'a', nameZh: '甲', name: 'A', children: [{ slug: 'a', nameZh: '乙', name: 'B', keys: [] }] }];
  assert.equal(validateCategoryTree(dupSlug).ok, false);
  assert.equal(validateCategoryTree([{ slug: 'other-products', nameZh: '甲', name: 'A', children: [] }]).ok, false);
  assert.equal(validateCategoryTree([{ slug: 'a', nameZh: '甲', name: '中文', children: [] }]).ok, false);
  assert.equal(validateCategoryTree([{ slug: 'a', nameZh: '', name: 'A', children: [] }]).ok, false);
  const dupKey = [{ slug: 'a', nameZh: '甲', name: 'A', children: [{ slug: 'b', nameZh: '乙', name: 'B', keys: ['k'] }, { slug: 'c', nameZh: '丙', name: 'C', keys: ['k'] }] }];
  assert.equal(validateCategoryTree(dupKey).ok, false);
});

test('slugFromName builds url-safe slugs', () => {
  assert.equal(slugFromName(' UDP  Sugars! '), 'udp-sugars');
});

test('a product can belong to several subcategories', () => {
  const { withCategories, productChildSlugs, matchesCategoryFilter, productsInNode, findCategoryNode } = require('../lib/category-tree.ts');
  const next = withCategories({ category: '', translations: {} }, ['cmp-sialic-acids', 'sialic-acids', 'udp-sugars', 'nope']);
  assert.equal(next.translations.en.category, 'CMP-Sialic Acids, Sialic Acids & Sugar Acids, UDP-Sugars');
  assert.deepEqual(next.translations.extraCategories, ['sialic-acids', 'udp-sugars']);
  assert.deepEqual(productChildSlugs(next), ['cmp-sialic-acids', 'sialic-acids', 'udp-sugars']);
  assert.equal(categoryPathForProduct(next).child.slug, 'cmp-sialic-acids', 'breadcrumbs use the primary category');
  assert.ok(matchesCategoryFilter(next, 'c:sialic-acids'));
  assert.ok(matchesCategoryFilter(next, 'g:monosaccharides'));
  assert.ok(!matchesCategoryFilter(next, 'other'));
  assert.equal(productsInNode(findCategoryNode('sialic-acids'), [next, p('x', '单糖')]).length, 1);
  const counted = countedCategoryTree([next, p('y', 'UDP-糖')]);
  const nucleotide = counted.groups.find((item) => item.group.slug === 'nucleotide-sugars');
  assert.equal(nucleotide.count, 2, 'a parent counts a product once even when two of its children match');
  assert.equal(nucleotide.children.find((item) => item.child.slug === 'udp-sugars').count, 2);
  assert.equal(counted.total, 2);
  const cleared = withCategories(next, []);
  assert.equal(cleared.category, '');
  assert.equal(cleared.translations.extraCategories, undefined);
});

test('the English category follows the category tree, not a stale stored value', () => {
  const { syncEnglishCategory } = require('../lib/category-tree.ts');
  const stale = { category: '修饰型 UDP-糖', translations: { en: { nameEn: 'X', category: 'Modified UDP-Sugars' } } };
  const synced = syncEnglishCategory(stale);
  assert.equal(synced.translations.en.category, 'UDP-Sugars');
  assert.equal(synced.translations.en.nameEn, 'X');
  assert.equal(synced.category, '修饰型 UDP-糖', 'the Chinese category text is left alone');
  const outside = { category: '未知', translations: { en: { category: 'Custom' } } };
  assert.equal(syncEnglishCategory(outside), outside);
});
