// Tests for the MyInvois edge function, with fake Supabase and fake LHDN servers.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const EINV = require('../einvoice.js');

const load = () => import(pathToFileURL(path.join(__dirname, '../supabase/functions/myinvois/index.ts')).href);

const ST = { tin: 'C1234567890', reg: '202001012345', msic: '46510', bizdesc: 'Wholesale', addr: '1 Jalan Satu', city: 'Kuala Lumpur', state: 'Wilayah Persekutuan Kuala Lumpur', phone: '010-3568678', email: 'a@aco.my' };
const SALE = { co: 'ACO', t: 'sale', no: 'INV-26-0001', date: '2026-12-15', cust: 'ABC', tax: 0, items: [{ desc: 'Widget', qty: 2, price: 50 }] };

function world(opts = {}) {
  const db = { s1: { id: 's1', co: 'ACO', t: 'sale', data: { ...SALE, ...(opts.sale || {}) } } };
  const calls = [];
  const fetchFn = async (url, init = {}) => {
    const u = new URL(url), m = init.method || 'GET';
    calls.push({ m, url: String(url), headers: init.headers || {}, body: init.body });
    const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
    if (u.host === 'sb.test') {
      assert.strictEqual(init.headers.Authorization, 'Bearer user-jwt');
      if (u.pathname === '/rest/v1/rpc/gl_can_edit') return json(opts.canEdit !== false);
      if (u.pathname === '/rest/v1/recs' && m === 'GET') {
        if (u.searchParams.get('t') === 'eq.set') return json([{ data: ST }]);
        if (u.searchParams.get('t') === 'eq.ceinv') { const id = JSON.parse(u.searchParams.get('data->sales').slice(3))[0]; return json(Object.values(db).filter(r => r.t === 'ceinv' && (r.data.sales || []).includes(id)).map(r => ({ no: r.data.no, s: r.data.einvStatus, u: r.data.einvUuid }))); }
        const r = db[u.searchParams.get('id').slice(3)];
        return json(r && opts.visible !== false ? [r] : []);
      }
      // Like PostgREST: only a row whose change stamp is still the one that was read is saved; the answer lists the rows saved.
      if (u.pathname === '/rest/v1/recs' && m === 'PATCH') {
        const r = db[u.searchParams.get('id').slice(3)], f = u.searchParams.get('data->>u');
        if (opts.patchFails && opts.patchFails(JSON.parse(init.body).data)) return json({ message: 'timeout' }, 500);
        if (f !== (r.data.u == null ? 'is.null' : 'eq.' + r.data.u)) return json([]);
        r.data = JSON.parse(init.body).data; return json([{ id: r.id }]);
      }
    }
    // LHDN's two sites: the keys work on one of them only (opts.test = the test site); the other one refuses the login.
    const here = opts.test ? 'preprod-api.myinvois.hasil.gov.my' : 'api.myinvois.hasil.gov.my';
    if (u.host.endsWith('api.myinvois.hasil.gov.my') && u.host !== here && u.pathname === '/connect/token') return json({ error: 'invalid_client' }, 400);
    if (u.host === here) {
      if (u.pathname === '/connect/token' && opts.down) return json({}, opts.down);
      if (opts.miss && u.pathname.endsWith('/details')) return json({}, opts.miss);
      if (u.pathname === '/connect/token' && opts.badKeys) return json({ error: 'invalid_client' }, 400);
      if (u.pathname === '/connect/token') return json({ access_token: 'tok', expires_in: 3600 });
      if (u.pathname === '/api/v1.0/documents/search') return opts.search ? opts.search(u, json) : json({ result: [], metadata: { totalCount: 0 } });
      if (u.pathname === '/api/v1.0/documentsubmissions/') {
        const b = JSON.parse(init.body);
        if (opts.post) { const x = opts.post(b, json); if (x) return x; }
        if (opts.reject) return json({ submissionUid: 'SUB1', acceptedDocuments: [], rejectedDocuments: [{ invoiceCodeNumber: b.documents[0].codeNumber, error: { code: 'BadArgument', message: 'Validation Error', details: [{ message: 'Buyer TIN is invalid', target: 'BuyerTIN' }] } }] }, 202);
        return json({ submissionUid: 'SUB1', acceptedDocuments: [{ uuid: 'UUID123', invoiceCodeNumber: b.documents[0].codeNumber }], rejectedDocuments: [] }, 202);
      }
      if (u.pathname === '/api/v1.0/documents/UUID123/details') return json({ uuid: 'UUID123', longId: 'LONG456', status: opts.invalid ? 'Invalid' : 'Valid', validationResults: { status: opts.invalid ? 'Invalid' : 'Valid', validationSteps: opts.invalid ? [{ status: 'Invalid', name: 'Step03', error: { error: 'Total amount mismatch', propertyPath: 'Invoice.LegalMonetaryTotal' } }] : [] } });
      if (u.pathname === '/api/v1.0/documents/state/UUID123/state') return json({ uuid: 'UUID123', status: 'Cancelled' });
    }
    throw new Error('unexpected fetch ' + m + ' ' + url);
  };
  return { db, calls, fetchFn };
}
const ENV = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', MYINVOIS_ENV: 'production', MYINVOIS_CLIENT_ID: 'gl-id', MYINVOIS_CLIENT_SECRET: 'gl-secret' };
const req = (body, jwt = 'user-jwt') => new Request('https://fn.test/myinvois', { method: 'POST', headers: { Authorization: 'Bearer ' + jwt, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const doc = (sale = SALE, st = ST) => EINV.build(sale, st, {}, 'ACO SDN BHD').doc;

test('submit: sends a signed-in, hashed document on behalf of the company and saves the result', async () => {
  const { makeHandler } = await load(); const w = world();
  const res = await (await makeHandler(ENV, w.fetchFn, async () => {})(req({ action: 'submit', id: 's1', doc: doc() }))).json();
  assert.deepStrictEqual(res, { ok: true, site: 'real', status: 'Valid', uuid: 'UUID123', longId: 'LONG456', error: '' });
  const tokenCall = w.calls.find(c => c.url.endsWith('/connect/token'));
  assert.strictEqual(tokenCall.headers.onbehalfof, 'C1234567890');
  const sub = JSON.parse(w.calls.find(c => c.url.includes('documentsubmissions')).body).documents[0];
  const json = Buffer.from(sub.document, 'base64').toString('utf8');
  assert.strictEqual(sub.documentHash, require('node:crypto').createHash('sha256').update(json).digest('hex'));
  assert.strictEqual(sub.codeNumber, 'INV-26-0001');
  assert.match(JSON.parse(json).Invoice[0].IssueTime[0]._, /^\d\d:\d\d:\d\dZ$/);
  const d = w.db.s1.data;
  assert.strictEqual(d.einvUuid, 'UUID123'); assert.strictEqual(d.einvLong, 'LONG456'); assert.strictEqual(d.einvStatus, 'Valid');
  assert.strictEqual(d.no, 'INV-26-0001'); // the rest of the invoice is kept
});

test('submit: LHDN rejection is saved with a readable reason', async () => {
  const { makeHandler } = await load(); const w = world({ reject: true });
  const res = await (await makeHandler(ENV, w.fetchFn, async () => {})(req({ action: 'submit', id: 's1', doc: doc() }))).json();
  assert.strictEqual(res.ok, false); assert.strictEqual(res.status, 'Rejected');
  assert.match(res.error, /Buyer TIN is invalid/);
  assert.strictEqual(w.db.s1.data.einvStatus, 'Rejected');
});

test('submit: invalid after validation shows the failing step', async () => {
  const { makeHandler } = await load(); const w = world({ invalid: true });
  const res = await (await makeHandler(ENV, w.fetchFn, async () => {})(req({ action: 'submit', id: 's1', doc: doc() }))).json();
  assert.strictEqual(res.status, 'Invalid'); assert.match(res.error, /Total amount mismatch/);
});

test('refuses: no access, view-only, other company TIN, wrong invoice, already sent, no keys', async () => {
  const { makeHandler } = await load();
  const run = async (w, body, env = ENV) => (await makeHandler(env, w.fetchFn, async () => {})(req(body))).json();
  assert.match((await run(world({ visible: false }), { action: 'submit', id: 's1', doc: doc() })).error, /no access/);
  assert.match((await run(world({ canEdit: false }), { action: 'submit', id: 's1', doc: doc() })).error, /can edit/);
  assert.match((await run(world(), { action: 'submit', id: 's1', doc: doc(SALE, { ...ST, tin: 'C999' }) })).error, /TIN does not match/);
  assert.match((await run(world(), { action: 'submit', id: 's1', doc: doc({ ...SALE, no: 'X' }) })).error, /does not match this invoice/);
  assert.match((await run(world({ sale: { einvUuid: 'U', einvStatus: 'Valid' } }), { action: 'submit', id: 's1', doc: doc() })).error, /Already sent/);
  assert.match((await run(world(), { action: 'submit', id: 's1', doc: doc() }, { ...ENV, MYINVOIS_CLIENT_ID: '' })).error, /not set up/);
  const noJwt = await makeHandler(ENV, world().fetchFn)(new Request('https://fn.test', { method: 'POST', body: '{}' }));
  assert.strictEqual(noJwt.status, 401);
});

test('a company with its own keys logs in without "on behalf of"', async () => {
  const { makeHandler } = await load(); const w = world();
  await makeHandler({ ...ENV, MYINVOIS_ID_C1234567890: 'own', MYINVOIS_SECRET_C1234567890: 's' }, w.fetchFn, async () => {})(req({ action: 'submit', id: 's1', doc: doc() }));
  const t = w.calls.find(c => c.url.endsWith('/connect/token'));
  assert.strictEqual(t.headers.onbehalfof, undefined); assert.match(t.body, /client_id=own/);
});

test('status and cancel', async () => {
  const { makeHandler } = await load(); const w = world({ sale: { einvUuid: 'UUID123', einvStatus: 'Submitted' } });
  const h = makeHandler(ENV, w.fetchFn, async () => {});
  assert.strictEqual((await (await h(req({ action: 'status', id: 's1' }))).json()).status, 'Valid');
  assert.match((await (await h(req({ action: 'cancel', id: 's1' }))).json()).error, /reason/);
  const c = await (await h(req({ action: 'cancel', id: 's1', reason: 'Wrong amount' }))).json();
  assert.strictEqual(c.status, 'Cancelled'); assert.strictEqual(w.db.s1.data.einvStatus, 'Cancelled');
});

test('consolidated e-Invoice (ceinv) and self-billed e-Invoice (pur) can be submitted', async () => {
  const { makeHandler } = await load();
  // consolidated
  const w = world(); w.db.c1 = { id: 'c1', co: 'ACO', t: 'ceinv', data: { co: 'ACO', t: 'ceinv', no: 'CON-202611', date: '2026-11-30', tax: 0, items: [{ desc: 'INV-1', qty: 1, price: 10 }] } };
  const cdoc = EINV.build(w.db.c1.data, ST, {}, 'ACO SDN BHD', null, { kind: 'cons' }).doc;
  const r1 = await (await makeHandler(ENV, w.fetchFn, async () => {})(req({ action: 'submit', id: 'c1', doc: cdoc }))).json();
  assert.strictEqual(r1.status, 'Valid'); assert.strictEqual(w.db.c1.data.einvUuid, 'UUID123');
  // self-billed: the company is the buyer
  const w2 = world(); w2.db.p1 = { id: 'p1', co: 'ACO', t: 'pur', data: { co: 'ACO', t: 'pur', no: 'PB-7', date: '2026-11-30', sup: 'GZ Metal', tax: 0, items: [{ desc: 'Coil', qty: 1, price: 100 }] } };
  const sup = { name: 'GZ Metal', country: 'China', addr: '1 Road', city: 'Guangzhou' };
  const sdoc = EINV.build({ ...w2.db.p1.data, no: EINV.selfNo(w2.db.p1.data) }, ST, sup, 'ACO SDN BHD', null, { kind: 'self', cls: '034' }).doc;
  const h2 = makeHandler(ENV, w2.fetchFn, async () => {});
  const r2 = await (await h2(req({ action: 'submit', id: 'p1', doc: sdoc }))).json();
  assert.strictEqual(r2.status, 'Valid');
  assert.strictEqual(JSON.parse(w2.calls.find(c => c.url.includes('documentsubmissions')).body).documents[0].codeNumber, 'SB-PB-7');
  // an ordinary (type 01) document can't be sent against a bill, and a self-billed one must name the company as buyer
  const w3 = world(); w3.db.p1 = w2.db.p1; w3.db.p1.data = { ...w2.db.p1.data, einvUuid: '', einvStatus: '' };
  const wrongType = EINV.build({ ...w3.db.p1.data, no: 'SB-PB-7' }, ST, {}, 'ACO', null).doc;
  assert.match((await (await makeHandler(ENV, w3.fetchFn, async () => {})(req({ action: 'submit', id: 'p1', doc: wrongType }))).json()).error, /type does not match/);
  const otherBuyer = EINV.build({ ...w3.db.p1.data, no: 'SB-PB-7' }, { ...ST, tin: 'C999' }, sup, 'ACO', null, { kind: 'self', cls: '034' }).doc;
  assert.match((await (await makeHandler(ENV, w3.fetchFn, async () => {})(req({ action: 'submit', id: 'p1', doc: otherBuyer }))).json()).error, /buyer TIN does not match/);
});

/* ---------- test site or real site ---------- */
const T_ENV = { ...ENV, MYINVOIS_ENV: undefined };
const call = async (env, w, body, log) => { const { makeHandler } = await load(); return (await makeHandler(env, w.fetchFn, async () => {}, log)(req(body))).json(); };
const OWN = { MYINVOIS_ID_C1234567890: 'own-id', MYINVOIS_SECRET_C1234567890: 'own-secret' };
const logins = w => w.calls.filter(c => c.url.endsWith('/connect/token')).map(c => new URL(c.url).host.startsWith('preprod') ? 'test' : 'real');
let nk = 0; const fresh = () => ({ MYINVOIS_ID_C1234567890: 'id' + ++nk, MYINVOIS_SECRET_C1234567890: 'sec' + nk }); // keys not logged in before

test('the keys decide the site: real keys use the real site, whatever MYINVOIS_ENV says', async () => {
  for (const v of ['production', ' Production \n', 'sandbox', 'prod', '', undefined]) {
    const w = world(), r = await call({ ...ENV, ...fresh(), MYINVOIS_ENV: v }, w, { action: 'site', id: 's1' });
    assert.deepStrictEqual(r, { ok: true, site: 'real', keys: 'own' }, JSON.stringify(v)); assert.deepStrictEqual(logins(w), ['real']);
  }
});

test('test-site keys use the test site, but never when MYINVOIS_ENV is production', async () => {
  for (const v of ['sandbox', '', undefined]) {
    const w = world({ test: true }), r = await call({ ...ENV, ...fresh(), MYINVOIS_ENV: v }, w, { action: 'site', id: 's1' });
    assert.deepStrictEqual(r, { ok: true, site: 'test', keys: 'own' }, JSON.stringify(v)); assert.deepStrictEqual(logins(w), ['real', 'test']);
  }
  const w = world({ test: true }), r = await call({ ...ENV, ...fresh(), MYINVOIS_ENV: 'PRODUCTION\u200B' }, w, { action: 'site', id: 's1' });
  assert.strictEqual(r.ok, false); assert.match(r.refused, /real site: invalid_client/); assert.deepStrictEqual(logins(w), ['real']);
});

test('one login is kept: the next request does not log in again', async () => {
  const env = { ...T_ENV, ...fresh() }, w = world({ test: true });
  await call(env, w, { action: 'site', id: 's1' }); const n = logins(w).length;
  await call(env, w, { action: 'submit', id: 's1', doc: doc() });
  assert.strictEqual(logins(w).length, n);
});

test('LHDN busy or down is not blamed on the keys, and never falls back to the test site', async () => {
  const w = world({ down: 503 }), r = await call({ ...T_ENV, ...fresh() }, w, { action: 'submit', id: 's1', doc: doc() });
  assert.match(r.error, /real site is busy or can’t be reached \(503\)/); assert.deepStrictEqual(logins(w), ['real']); assert.strictEqual(w.db.s1.data.einvStatus, undefined);
});

test('no connection to LHDN gives a clear message', async () => {
  const w = world(), f = w.fetchFn; w.fetchFn = async (u, i) => { if (String(u).includes('hasil.gov.my')) throw new TypeError('error sending request'); return f(u, i); };
  assert.match((await call({ ...T_ENV, ...fresh() }, w, { action: 'site', id: 's1' })).refused, /real site is busy or can’t be reached \(no connection\)/);
});

test('the log says which site accepted the login, never the keys', async () => {
  const lines = [], env = { ...T_ENV, ...fresh() };
  await call(env, world({ test: true }), { action: 'site', id: 's1' }, m => lines.push(m));
  assert.deepStrictEqual(lines, ['own keys, real site: invalid_client', 'own keys, test site: accepted']);
});

test('spaces and line breaks around the keys are ignored', async () => {
  const w = world({ sale: { einvUuid: 'UUID123', einvStatus: 'Valid' } });
  await call({ ...ENV, MYINVOIS_ID_C1234567890: '  own-a \n', MYINVOIS_SECRET_C1234567890: '\tsec-a\r\n' }, w, { action: 'status', id: 's1' });
  const b = new URLSearchParams(w.calls.find(c => c.url.endsWith('/connect/token')).body);
  assert.strictEqual(b.get('client_id'), 'own-a'); assert.strictEqual(b.get('client_secret'), 'sec-a');
  // a key that is only spaces is no key
  assert.strictEqual((await call({ ...ENV, MYINVOIS_CLIENT_ID: '  ' }, world(), { action: 'site', id: 's1' })).keys, 'none');
});

test('site: tells which site and whose keys, never the keys, and only to people who can edit the company', async () => {
  const w = world(), r = await call({ ...ENV, ...OWN }, w, { action: 'site', id: 's1' });
  assert.deepStrictEqual(r, { ok: true, site: 'real', keys: 'own' });
  assert.ok(!w.calls.some(c => c.m === 'PATCH' || (c.url.includes('hasil.gov.my') && !c.url.endsWith('/connect/token')))); // only logs in; sends and saves nothing
  assert.strictEqual((await call(ENV, world(), { action: 'site', id: 's1' })).keys, 'firm');
  assert.match((await call(ENV, world({ canEdit: false }), { action: 'site', id: 's1' })).error, /can edit/);
  assert.match((await call(ENV, world({ visible: false }), { action: 'site', id: 's1' })).error, /no access/);
});

test('test site: the result is marked as a test and does not stop the real e-Invoice', async () => {
  const w = world({ test: true }), T_ENV = { ...ENV, ...fresh(), MYINVOIS_ENV: '' };
  const r = await call(T_ENV, w, { action: 'submit', id: 's1', doc: doc() });
  assert.strictEqual(r.ok, true); assert.strictEqual(r.site, 'test'); assert.strictEqual(r.status, 'Test: Valid');
  assert.strictEqual(w.db.s1.data.einvStatus, 'Test: Valid');
  assert.strictEqual((await call(T_ENV, w, { action: 'status', id: 's1' })).status, 'Test: Valid');
  assert.strictEqual((await call(T_ENV, w, { action: 'cancel', id: 's1', reason: 'try' })).status, 'Test: Cancelled');
  // on the real site a test can't be checked or cancelled, only sent for real
  const live = world({ sale: { einvUuid: 'TESTUUID', einvLong: 'TL', einvStatus: 'Test: Valid' } });
  assert.match((await call(ENV, live, { action: 'status', id: 's1' })).error, /only a test/);
  assert.match((await call(ENV, live, { action: 'cancel', id: 's1', reason: 'x' })).error, /only a test/);
  assert.ok(!live.calls.some(c => c.url.includes('hasil.gov.my') && !c.url.endsWith('/connect/token')));
  assert.strictEqual((await call(ENV, live, { action: 'submit', id: 's1', doc: doc() })).status, 'Valid');
  assert.strictEqual(live.db.s1.data.einvUuid, 'UUID123');
});

test('a real rejection after a test does not keep the test number', async () => {
  const w = world({ reject: true, sale: { einvUuid: 'TESTUUID', einvLong: 'TL', einvSubUid: 'TS', einvStatus: 'Test: Valid' } });
  await call(ENV, w, { action: 'submit', id: 's1', doc: doc() });
  const d = w.db.s1.data;
  assert.deepStrictEqual([d.einvStatus, d.einvUuid, d.einvLong, d.einvSubUid], ['Rejected', '', '', '']);
});

test('a real e-Invoice is never changed or sent again from the test site', async () => {
  const T_ENV = { ...ENV, ...fresh(), MYINVOIS_ENV: '' };
  const sale = { einvUuid: 'REAL1', einvLong: 'L1', einvStatus: 'Valid' }, w = world({ test: true, miss: 404, sale }), before = JSON.stringify(w.db.s1.data);
  const r = await call(T_ENV, w, { action: 'status', id: 's1' });
  assert.strictEqual(r.ok, false); assert.match(r.error, /Login to LHDN’s TEST site works/); assert.match(r.error, /from the real MyInvois site/);
  assert.match((await call(T_ENV, w, { action: 'submit', id: 's1', doc: doc() })).error, /Already sent/);
  assert.strictEqual(JSON.stringify(w.db.s1.data), before);
  const c = world({ test: true, sale: { ...sale, einvStatus: 'Cancelled' } });
  assert.match((await call(T_ENV, c, { action: 'submit', id: 's1', doc: doc() })).error, /already has a real LHDN number/);
  assert.strictEqual(c.db.s1.data.einvUuid, 'REAL1');
});

test('a refused login says what LHDN answered and what to do, and never shows the keys', async () => {
  const sale = { einvUuid: 'REAL1', einvStatus: 'Valid' }, bad = { MYINVOIS_ID_C1234567890: 'bad-id', MYINVOIS_SECRET_C1234567890: 'bad-secret' };
  const w = world({ badKeys: true, sale }), t = (await call({ ...T_ENV, ...bad }, w, { action: 'status', id: 's1' })).error;
  assert.match(t, /real site: invalid_client; LHDN’s TEST site: invalid_client/); assert.match(t, /own Client ID/); assert.match(t, /MYINVOIS_SECRET_C1234567890/);
  const r = (await call({ ...ENV, ...bad }, world({ badKeys: true, sale }), { action: 'status', id: 's1' })).error;
  assert.match(r, /real site: invalid_client/); assert.doesNotMatch(r, /TEST/);
  const f = (await call(T_ENV, world({ badKeys: true, sale }), { action: 'site', id: 's1' })).refused || ''; // the firm's keys may still be logged in from another test
  for (const e of [t, r, f]) assert.doesNotMatch(e, /bad-id|bad-secret|gl-id|gl-secret/);
  assert.strictEqual(w.db.s1.data.einvUuid, 'REAL1');
  const same = (await call({ ...T_ENV, MYINVOIS_ID_C1234567890: 'x1', MYINVOIS_SECRET_C1234567890: 'x1' }, world({ badKeys: true }), { action: 'site', id: 's1' })).refused;
  assert.match(same, /are the same/);
});

/* ---------- never sent twice, never lost ---------- */
const posts = w => w.calls.filter(c => c.url.includes('documentsubmissions')).length;
const atLhdn = (x = {}) => (u, json) => json({ result: [{ uuid: 'OLD1', internalId: 'INV-26-0001', supplierTIN: 'C1234567890', typeName: 'Invoice', status: 'Valid', totalPayableAmount: 100, ...x }] });
const old = min => new Date(Date.now() - min * 60000).toISOString();

test('two submits at the same time: only one goes to LHDN', async () => {
  const w = world(), [a, b] = await Promise.all([1, 2].map(() => call(ENV, w, { action: 'submit', id: 's1', doc: doc() })));
  assert.strictEqual(posts(w), 1); assert.deepStrictEqual([a.ok, b.ok].sort(), [false, true]);
  assert.match((a.ok ? b : a).error, /being sent to LHDN right now|Already sent/);
  assert.strictEqual(w.db.s1.data.einvUuid, 'UUID123');
});

test('the change stamp moves, and a payment saved while LHDN is checking is kept', async () => {
  const w = world({ sale: { u: 5 }, post: () => { const d = w.db.s1.data; w.db.s1.data = { ...d, u: d.u + 1, pays: [{ d: '2026-12-16', a: 100 }] }; } });
  assert.strictEqual((await call(ENV, w, { action: 'submit', id: 's1', doc: doc(), u: 5 })).status, 'Valid');
  const d = w.db.s1.data; assert.strictEqual(d.pays.length, 1); assert.ok(d.u > 1e12); assert.strictEqual(d.einvUuid, 'UUID123');
});

test('a copy opened before someone else changed the invoice is not sent', async () => {
  const w = world({ sale: { u: 9 } }), r = await call(ENV, w, { action: 'submit', id: 's1', doc: doc(), u: 5 });
  assert.match(r.error, /changed after the page was opened/); assert.strictEqual(r.stale, true); assert.strictEqual(posts(w), 0);
});

test('LHDN accepted it but its answer about the details is lost: the number is still saved', async () => {
  const w = world(), f = w.fetchFn; w.fetchFn = async (u, i) => { if (String(u).endsWith('/details')) throw new TypeError('connection reset'); return f(u, i); };
  const r = await call(ENV, w, { action: 'submit', id: 's1', doc: doc() });
  assert.strictEqual(r.ok, true); assert.strictEqual(r.status, 'Submitted'); assert.strictEqual(w.db.s1.data.einvUuid, 'UUID123');
});

test('accepted, but it can’t be saved here: says so, and the next submit finds it at LHDN instead of sending again', async () => {
  const o = { patchFails: d => d.einvUuid === 'UUID123' }, w = world(o);
  const r = await call(ENV, w, { action: 'submit', id: 's1', doc: doc() });
  assert.match(r.error, /has accepted this e-Invoice \(UUID UUID123\)/); assert.strictEqual(w.db.s1.data.einvStatus, 'Sending');
  assert.match((await call(ENV, w, { action: 'submit', id: 's1', doc: doc() })).error, /right now/);
  o.patchFails = null; o.search = atLhdn({ uuid: 'UUID123' }); w.db.s1.data.einvAt = old(3); const n0 = w.calls.length;
  const r2 = await call(ENV, w, { action: 'submit', id: 's1', doc: doc() });
  assert.strictEqual(r2.status, 'Valid'); assert.strictEqual(w.db.s1.data.einvUuid, 'UUID123'); assert.strictEqual(posts(w), 1);
  // after a cut-off send, LHDN is asked for everything received since then, not by number
  const q = new URL(w.calls.slice(n0).find(c => c.url.includes('/documents/search')).url).searchParams;
  assert.strictEqual(q.get('searchQuery'), null); assert.ok(Date.now() - Date.parse(q.get('submissionDateFrom')) < 15 * 60000);
});

test('no answer from LHDN to the submit: found there → saved; not found → stays "Sending" and is looked up first next time', async () => {
  let n = 0; const drop = o => { const w = world(o), f = w.fetchFn; w.fetchFn = async (u, i) => { if (String(u).includes('documentsubmissions')) { await f(u, i); throw new TypeError('timeout'); } return f(u, i); }; return w; };
  const w = drop({ search: (u, json) => (++n === 1 ? json({ result: [] }) : atLhdn({ uuid: 'UUID123' })(u, json)) });
  assert.strictEqual((await call(ENV, w, { action: 'submit', id: 's1', doc: doc() })).status, 'Valid'); assert.strictEqual(w.db.s1.data.einvUuid, 'UUID123');
  const w2 = drop({}), r2 = await call(ENV, w2, { action: 'submit', id: 's1', doc: doc() });
  assert.match(r2.error, /may or may not have received/); assert.strictEqual(w2.db.s1.data.einvStatus, 'Sending');
  assert.match((await call(ENV, w2, { action: 'status', id: 's1' })).error, /cut off/);
  // the search does not work either: nothing is sent while it is not known
  const w3 = world({ sale: { einvStatus: 'Sending', einvAt: old(5) }, search: (u, json) => json({}, 503) });
  assert.match((await call(ENV, w3, { action: 'submit', id: 's1', doc: doc() })).error, /Nothing was sent/); assert.strictEqual(posts(w3), 0); assert.strictEqual(w3.db.s1.data.einvStatus, 'Sending');
});

test('LHDN already has this number: the same amount is linked, another amount is refused, other documents are ignored', async () => {
  const w = world({ search: atLhdn({ uuid: 'UUID123' }) }), r = await call(ENV, w, { action: 'submit', id: 's1', doc: doc() });
  assert.strictEqual(r.uuid, 'UUID123'); assert.strictEqual(posts(w), 0);
  const w2 = world({ search: atLhdn({ totalPayableAmount: 80 }) }), r2 = await call(ENV, w2, { action: 'submit', id: 's1', doc: doc() });
  assert.match(r2.error, /already has e-Invoice INV-26-0001 .* 80\.00 .* 100\.00/); assert.strictEqual(posts(w2), 0); assert.strictEqual(w2.db.s1.data.einvStatus, '');
  for (const x of [{ status: 'Cancelled' }, { status: 'Invalid' }, { internalId: 'INV-26-00011' }, { supplierTIN: 'C999' }, { typeName: 'Self-billed Invoice' }]) {
    const v = world({ search: atLhdn(x) }); assert.strictEqual((await call(ENV, v, { action: 'submit', id: 's1', doc: doc() })).status, 'Valid', JSON.stringify(x)); assert.strictEqual(posts(v), 1);
  }
  // LHDN's search finds nothing for a number with a dash, so only its longest part with digits is searched
  assert.match(w.calls.find(c => c.url.includes('/documents/search')).url, /searchQuery=0001$/);
  // a normal first submit goes on when only the search is not available
  const v = world({ search: (u, json) => json({}, 403) }); assert.strictEqual((await call(ENV, v, { action: 'submit', id: 's1', doc: doc() })).status, 'Valid');
});

test('a foreign-currency invoice is recognised at LHDN by its RM total; another RM amount is still refused', async () => {
  const fx = () => { const d = JSON.parse(JSON.stringify(doc())); d.Invoice[0].TaxExchangeRate = [{ SourceCurrencyCode: [{ _: 'USD' }], TargetCurrencyCode: [{ _: 'MYR' }], CalculationRate: [{ _: 4.2135 }] }]; return d; };
  const w = world({ search: atLhdn({ uuid: 'UUIDFX', totalPayableAmount: 421.35 }) }), r = await call(ENV, w, { action: 'submit', id: 's1', doc: fx() });
  assert.strictEqual(r.uuid, 'UUIDFX'); assert.strictEqual(posts(w), 0);
  const w2 = world({ search: atLhdn({ totalPayableAmount: 430 }) }), r2 = await call(ENV, w2, { action: 'submit', id: 's1', doc: fx() });
  assert.match(r2.error, /already has e-Invoice/); assert.strictEqual(posts(w2), 0);
  // an RM invoice never uses a rate
  const w3 = world({ search: atLhdn({ totalPayableAmount: 421.35 }) }); assert.match((await call(ENV, w3, { action: 'submit', id: 's1', doc: doc() })).error, /already has e-Invoice/);
});
test('LHDN busy is not saved as a rejection; a refused document is', async () => {
  for (const [st, re] of [[429, /busy/], [403, /did not take it/]]) {
    const w = world({ post: (b, json) => json({}, st) }), r = await call(ENV, w, { action: 'submit', id: 's1', doc: doc() });
    assert.match(r.error, re); assert.doesNotMatch(r.error, /\{\}/); assert.strictEqual(w.db.s1.data.einvStatus, '');
  }
  const w5 = world({ post: (b, json) => json({}, 503) }); assert.match((await call(ENV, w5, { action: 'submit', id: 's1', doc: doc() })).error, /503/); assert.strictEqual(w5.db.s1.data.einvStatus, 'Sending');
  const w4 = world({ post: (b, json) => json({ error: { message: 'Bad structure' } }, 400) }); assert.strictEqual((await call(ENV, w4, { action: 'submit', id: 's1', doc: doc() })).status, 'Rejected'); assert.match(w4.db.s1.data.einvErr, /Bad structure/);
});

test('a login LHDN no longer accepts is renewed once', async () => {
  let n = 0; const w = world({ post: (b, json) => (++n === 1 ? json({}, 401) : null) });
  assert.strictEqual((await call({ ...ENV, ...fresh() }, w, { action: 'submit', id: 's1', doc: doc() })).status, 'Valid');
  assert.strictEqual(logins(w).length, 2);
});

test('a sale inside a submitted consolidated e-Invoice, or a cancelled one, is not sent on its own', async () => {
  const w = world(); w.db.c1 = { id: 'c1', co: 'ACO', t: 'ceinv', data: { no: 'CON-202612', sales: ['s1'], einvUuid: 'C', einvStatus: 'Valid' } };
  assert.match((await call(ENV, w, { action: 'submit', id: 's1', doc: doc() })).error, /CON-202612/); assert.strictEqual(posts(w), 0);
  w.db.c1.data.einvStatus = 'Cancelled'; assert.strictEqual((await call(ENV, w, { action: 'submit', id: 's1', doc: doc() })).status, 'Valid');
  assert.match((await call(ENV, world({ sale: { cancelled: true } }), { action: 'submit', id: 's1', doc: doc() })).error, /cancelled here/);
});
