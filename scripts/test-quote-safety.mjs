import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { testLoader } from './ts-test-loader.mjs';

const calls = { added: [], updated: [], emails: 0 };
const fakeProducts = [
  { id: 'p-1', sku: 'S1', nameCn: '木糖', nameEn: 'D-Xylose', cas: '58-86-6', packageSize: '1g' },
  { id: 'p-2', sku: 'S2', nameCn: '葡萄糖', nameEn: 'D-Glucose', cas: '50-99-7', packageSize: '5g' }
];
let emailBehaviour = 'ok';
const overrides = {
  '@/lib/cms': {
    getProducts: async () => fakeProducts,
    addQuote: async (quote) => { calls.added.push(quote); },
    getQuotes: async () => [],
    updateQuoteProgress: async (updates) => { calls.updated.push(updates); }
  },
  '@/lib/email': {
    sendQuoteNotification: async () => {
      calls.emails += 1;
      if (emailBehaviour === 'throw') throw new Error('provider exploded: secret-detail');
      if (emailBehaviour === 'fail') return { ok: false, error: 'provider said: secret-detail' };
      return { ok: true };
    }
  }
};
let signedIn = true;
const loginOverrides = {
  '@/lib/adminAuth': {
    adminCookieName: 'test-session', adminSessionMaxAge: 60,
    authenticateAdmin: async () => null,
    createAdminSession: async () => 'token'
  }
};
const load = testLoader(overrides);
const loadLogin = testLoader(loginOverrides);
const guarded = testLoader({
  ...overrides,
  '@/lib/adminAuth': {
    adminDenied: async () => (signedIn ? null : new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401 }))
  }
});

const input = load('lib/quote-input.ts');
const limiter = load('lib/rate-limit.ts');
const t = (zh, en) => en;
const goodCustomer = { name: 'Ann', company: 'Lab Ltd', phone: '123456', email: 'ann@example.com', region: 'AU', remark: 'hello' };
const post = (route, body, headers = {}) => route.POST(new Request('http://localhost/api/quotes', {
  method: 'POST', headers: { 'content-type': 'application/json', ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body)
}));

test('quantities are always whole numbers within limits', () => {
  assert.equal(input.normalizeQuantity('abc'), 1);
  assert.equal(input.normalizeQuantity(NaN), 1);
  assert.equal(input.normalizeQuantity(undefined), 1);
  assert.equal(input.normalizeQuantity(-5), 1);
  assert.equal(input.normalizeQuantity(0), 1);
  assert.equal(input.normalizeQuantity(2.9), 2);
  assert.equal(input.normalizeQuantity('12'), 12);
  assert.equal(input.normalizeQuantity(1e12), input.quoteLimits.quantity);
});

test('incoming lines are cleaned and capped', () => {
  assert.deepEqual(input.normalizeIncomingLines('nope'), []);
  assert.deepEqual(input.normalizeIncomingLines(null), []);
  const lines = input.normalizeIncomingLines([{ id: ' p-1 ', qty: 'x' }, null, 5, { qty: 3 }, { id: 'x'.repeat(500) }, { id: 'p-2', qty: 4 }]);
  assert.deepEqual(lines, [{ id: 'p-1', qty: 1 }, { id: 'p-2', qty: 4 }]);
  const many = Array.from({ length: 1000 }, (_, i) => ({ id: `p-${i}`, qty: 1 }));
  assert.equal(input.normalizeIncomingLines(many).length, input.quoteLimits.lines);
});

test('customer details are trimmed, required and length-limited', () => {
  const ok = input.validateQuoteCustomer({ ...goodCustomer, name: '  Ann  ' }, t);
  assert.deepEqual(ok.errors, {});
  assert.equal(ok.customer.name, 'Ann');
  const empty = input.validateQuoteCustomer({}, t);
  assert.deepEqual(Object.keys(empty.errors).sort(), ['company', 'email', 'name', 'phone']);
  assert.ok(input.validateQuoteCustomer({ ...goodCustomer, email: 'not-an-email' }, t).errors.email);
  assert.ok(input.validateQuoteCustomer({ ...goodCustomer, remark: 'x'.repeat(2001) }, t).errors.form);
  assert.ok(input.validateQuoteCustomer({ ...goodCustomer, name: 'x'.repeat(101) }, t).errors.name);
  assert.deepEqual(input.validateQuoteCustomer(null, t).customer.name, '');
});

test('admin quote updates keep only id, a known status and a bounded note', () => {
  const updates = input.parseQuoteProgressUpdates({ quotes: [{ id: 'Q1', status: '已处理', salesNote: 'called', customer: { name: 'changed' }, lines: [] }] });
  assert.deepEqual(updates, [{ id: 'Q1', status: '已处理', salesNote: 'called' }]);
  assert.equal(input.parseQuoteProgressUpdates({ quotes: [{ id: 'Q1', status: 'hacked', salesNote: '' }] }), null);
  assert.equal(input.parseQuoteProgressUpdates({ quotes: [{ id: '', status: '待处理', salesNote: '' }] }), null);
  assert.equal(input.parseQuoteProgressUpdates({ quotes: [{ id: 'Q1', status: '待处理', salesNote: 'x'.repeat(5001) }] }), null);
  assert.equal(input.parseQuoteProgressUpdates({ quotes: 'nope' }), null);
  assert.equal(input.parseQuoteProgressUpdates(null), null);
});

test('inquiry numbers differ when two arrive in the same millisecond', () => {
  const a = input.newQuoteId(1700000000000, () => 0.123);
  const b = input.newQuoteId(1700000000000, () => 0.456);
  assert.match(a, /^Q\d{16}$/);
  assert.notEqual(a, b);
});

test('rate limiter blocks after the limit, resets after the window and separates keys', () => {
  limiter.resetRateLimits();
  const now = 1_000_000;
  for (let i = 0; i < 3; i += 1) assert.equal(limiter.rateLimit('k', 3, 60_000, now).ok, true);
  const blocked = limiter.rateLimit('k', 3, 60_000, now + 1000);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.retryAfterSeconds, 59);
  assert.equal(limiter.rateLimit('other', 3, 60_000, now).ok, true);
  assert.equal(limiter.rateLimit('k', 3, 60_000, now + 60_001).ok, true);
});

test('client address uses the entry added by the trusted proxy, not one the visitor forged', () => {
  const request = (headers) => new Request('http://localhost/', { headers });
  assert.equal(limiter.clientAddress(request({ 'x-forwarded-for': '6.6.6.6, 203.0.113.9' })), '203.0.113.9');
  assert.equal(limiter.clientAddress(request({ 'x-real-ip': '198.51.100.4' })), '198.51.100.4');
  assert.equal(limiter.clientAddress(request({})), 'unknown');
});

test('public quote route saves one inquiry, never leaks provider errors and survives email failures', async () => {
  limiter.resetRateLimits();
  const route = load('app/api/quotes/route.ts');
  calls.added.length = 0;

  const bad = await post(route, '{not json');
  assert.equal(bad.status, 400);

  emailBehaviour = 'fail';
  const response = await post(route, { locale: 'en', customer: goodCustomer, lines: [{ id: 'p-1', qty: 'abc' }, { id: 'missing', qty: 2 }] }, { 'x-forwarded-for': '203.0.113.1' });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.deepEqual(Object.keys(payload).sort(), ['ok', 'quote']);
  assert.deepEqual(Object.keys(payload.quote), ['id']);
  assert.ok(!JSON.stringify(payload).includes('secret-detail'));
  assert.equal(calls.added.length, 1);
  assert.equal(calls.added[0].lines.length, 1);
  assert.equal(calls.added[0].lines[0].qty, 1, 'non-numeric quantity becomes 1, never NaN');

  emailBehaviour = 'throw';
  const afterThrow = await post(route, { locale: 'en', customer: goodCustomer, lines: [{ id: 'p-2', qty: 2 }] }, { 'x-forwarded-for': '203.0.113.2' });
  assert.equal(afterThrow.status, 200, 'inquiry is saved, so an email exception is not shown to the customer');
  assert.equal(calls.added.length, 2);
  emailBehaviour = 'ok';
});

test('public quote route validates input and rate limits repeated submissions', async () => {
  limiter.resetRateLimits();
  const route = load('app/api/quotes/route.ts');
  calls.added.length = 0;
  const invalid = await post(route, { locale: 'en', customer: { ...goodCustomer, email: 'x' }, lines: [] }, { 'x-forwarded-for': '203.0.113.7' });
  assert.equal(invalid.status, 400);
  const errors = (await invalid.json()).errors;
  assert.ok(errors.email && errors.lines);
  assert.equal(calls.added.length, 0);

  limiter.resetRateLimits();
  const statuses = [];
  for (let i = 0; i < 7; i += 1) {
    const r = await post(route, { locale: 'en', customer: goodCustomer, lines: [{ id: 'p-1', qty: 1 }] }, { 'x-forwarded-for': '203.0.113.8' });
    statuses.push(r.status);
  }
  assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429, 429]);
  const other = await post(route, { locale: 'en', customer: goodCustomer, lines: [{ id: 'p-1', qty: 1 }] }, { 'x-forwarded-for': '203.0.113.9' });
  assert.equal(other.status, 200, 'another visitor is not affected');
  limiter.resetRateLimits();
});

test('admin quote route needs sign-in, validates input and only updates status and note', async () => {
  const route = guarded('app/api/admin/quotes/route.ts');
  calls.updated.length = 0;
  const put = (body) => route.PUT(new Request('http://localhost/api/admin/quotes', { method: 'PUT', body: typeof body === 'string' ? body : JSON.stringify(body) }));

  signedIn = false;
  assert.equal((await put({ quotes: [] })).status, 401);
  assert.equal((await route.GET()).status, 401);
  assert.equal(calls.updated.length, 0);

  signedIn = true;
  assert.equal((await put('{bad')).status, 400);
  assert.equal((await put({ quotes: [{ id: 'Q1', status: 'bogus', salesNote: '' }] })).status, 400);
  const ok = await put({ quotes: [{ id: 'Q1', status: '已报价', salesNote: 'n', customer: { name: 'changed' } }] });
  assert.equal(ok.status, 200);
  assert.deepEqual(calls.updated, [[{ id: 'Q1', status: '已报价', salesNote: 'n' }]]);
});

test('admin login rejects malformed requests and slows repeated guessing', async () => {
  limiter.resetRateLimits();
  const route = loadLogin('app/api/admin/login/route.ts');
  const attempt = (body, ip = '203.0.113.50') => route.POST(new Request('http://localhost/api/admin/login', {
    method: 'POST', headers: { 'x-forwarded-for': ip }, body: typeof body === 'string' ? body : JSON.stringify(body)
  }));
  assert.equal((await attempt('{bad')).status, 400);
  assert.equal((await attempt({ email: '', password: '' })).status, 400);
  const statuses = [];
  for (let i = 0; i < 12; i += 1) statuses.push((await attempt({ email: `a${i}@example.com`, password: 'wrong' })).status);
  assert.deepEqual(statuses, [401, 401, 401, 401, 401, 401, 401, 401, 401, 401, 429, 429]);
  assert.equal((await attempt({ email: 'b@example.com', password: 'wrong' }, '203.0.113.51')).status, 401, 'other addresses unaffected');
  limiter.resetRateLimits();
});

test('regressions: quotes are never deleted in bulk and every admin API returns 401 instead of throwing', () => {
  const cms = fs.readFileSync('lib/cms.ts', 'utf8');
  assert.ok(!/saveQuotes/.test(cms), 'saveQuotes (delete-all then reinsert) must not come back');
  assert.ok(!/delete from public\.quotes/i.test(cms));
  assert.ok(!/method:\s*"DELETE"[^}]*quotes/.test(cms.replace(/\s+/g, ' ')));
  const adminDir = 'app/api/admin';
  for (const entry of fs.readdirSync(adminDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || ['login', 'logout'].includes(entry.name)) continue;
    const source = fs.readFileSync(path.join(adminDir, entry.name, 'route.ts'), 'utf8');
    assert.ok(source.includes('adminDenied()'), `${entry.name} route checks sign-in with adminDenied`);
    assert.ok(!/await requireAdmin\(\)/.test(source), `${entry.name} route no longer throws for visitors`);
  }
});
