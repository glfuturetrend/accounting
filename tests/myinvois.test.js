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
        const r = db[u.searchParams.get('id').slice(3)];
        return json(r && opts.visible !== false ? [r] : []);
      }
      if (u.pathname === '/rest/v1/recs' && m === 'PATCH') { db[u.searchParams.get('id').slice(3)].data = JSON.parse(init.body).data; return new Response(null, { status: 204 }); }
    }
    if (u.host === 'preprod-api.myinvois.hasil.gov.my') {
      if (u.pathname === '/connect/token') return json({ access_token: 'tok', expires_in: 3600 });
      if (u.pathname === '/api/v1.0/documentsubmissions/') {
        const b = JSON.parse(init.body);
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
const ENV = { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', MYINVOIS_CLIENT_ID: 'gl-id', MYINVOIS_CLIENT_SECRET: 'gl-secret' };
const req = (body, jwt = 'user-jwt') => new Request('https://fn.test/myinvois', { method: 'POST', headers: { Authorization: 'Bearer ' + jwt, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const doc = (sale = SALE, st = ST) => EINV.build(sale, st, {}, 'ACO SDN BHD').doc;

test('submit: sends a signed-in, hashed document on behalf of the company and saves the result', async () => {
  const { makeHandler } = await load(); const w = world();
  const res = await (await makeHandler(ENV, w.fetchFn, async () => {})(req({ action: 'submit', id: 's1', doc: doc() }))).json();
  assert.deepStrictEqual(res, { ok: true, status: 'Valid', uuid: 'UUID123', longId: 'LONG456', error: '' });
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
