// @ts-nocheck
// GL Accounting — submit e-Invoices to LHDN MyInvois.
//
// Runs as a Supabase Edge Function named "myinvois". The browser sends the
// invoice it built (einvoice.js); this function checks the person may edit
// that company, logs in to MyInvois with keys kept only in Supabase secrets,
// submits it, and saves the UUID / status back on the invoice.
//
// Secrets (Supabase → Edge Functions → Secrets):
//   MYINVOIS_ENV            "production" = LHDN's real site; anything else = LHDN's test site (sandbox)
//   MYINVOIS_CLIENT_ID      } one set for GL Future Trend as intermediary:
//   MYINVOIS_CLIENT_SECRET  } submits on behalf of each company's TIN
//   MYINVOIS_ID_<TIN> / MYINVOIS_SECRET_<TIN>   (optional) a company's own
//                           ERP keys; used instead, without "on behalf of"
// Spaces and line breaks pasted together with a value are ignored.
// SUPABASE_URL and SUPABASE_ANON_KEY are provided by Supabase.
//
// Every answer about an invoice says which site was used (site: "real" or "test").
// A result from the test site is saved as "Test: Valid", "Test: Rejected" …, so it
// never counts as a real e-Invoice and the invoice can still be sent for real.
//
// Written as plain JavaScript (valid TypeScript) so the tests run in Node.

const HOSTS = {
  sandbox: 'https://preprod-api.myinvois.hasil.gov.my',
  production: 'https://api.myinvois.hasil.gov.my',
};
const EINV_KEYS = ['einvUuid', 'einvLong', 'einvStatus', 'einvErr', 'einvSubUid', 'einvAt'];
const tokens = new Map(); // key → { token, exp }

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const enc = new TextEncoder();
async function sha256Hex(s) {
  const h = await crypto.subtle.digest('SHA-256', enc.encode(s));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function b64(s) {
  let bin = ''; for (const b of enc.encode(s)) bin += String.fromCharCode(b);
  return btoa(bin);
}
// A secret as it was meant: without the spaces, line breaks or invisible characters that come along when pasting.
export const tidy = v => String(v == null ? '' : v).replace(/[\s\u200B-\u200D\u2060]+/g, '');
const TEST = 'Test: ', isTest = st => String(st || '').startsWith(TEST);
const val = x => (Array.isArray(x) ? (x[0] && x[0]._) : undefined);

// Supplier TIN, buyer TIN, document type and number inside a UBL JSON document.
export function docFacts(doc) {
  const inv = doc && Array.isArray(doc.Invoice) && doc.Invoice[0];
  if (!inv) return {};
  const tinOf = side => {
    const party = (((inv[side] || [])[0] || {}).Party || [])[0] || {};
    const t = (party.PartyIdentification || []).map(p => (p.ID || [])[0]).find(i => i && i.schemeID === 'TIN');
    return t && t._;
  };
  return { no: val(inv.ID), type: val(inv.InvoiceTypeCode), tin: tinOf('AccountingSupplierParty'), buyerTin: tinOf('AccountingCustomerParty') };
}

// What may be sent for each kind of record:
//   sale  — the company's own sales invoice (type 01, company = supplier)
//   ceinv — consolidated e-Invoice to the general public for a month (type 01, company = supplier)
//   pur / exp — self-billed e-Invoice for a supplier bill or expense (type 11, company = buyer), numbered SB-<no>
const KINDS = { sale: 'own', ceinv: 'own', pur: 'self', exp: 'self' };
export const selfNo = (d, id) => (d && String(d.sbNo || '').trim()) || 'SB-' + (String((d && d.no) || '').trim() || String(id || '').slice(-8));

// LHDN error objects → one readable line.
export function errText(e) {
  if (!e) return '';
  if (typeof e === 'string') return e;
  const parts = [];
  const walk = o => {
    if (!o || typeof o !== 'object') return;
    const m = o.message || o.error || o.errorMs;
    if (typeof m === 'string' && !parts.includes(m)) parts.push(o.propertyPath || o.target ? `${m} (${o.propertyPath || o.target})` : m);
    for (const k of ['error', 'details', 'innerError', 'validationSteps']) {
      const v = o[k]; if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') walk(v);
    }
  };
  walk(e);
  return parts.join(' · ').slice(0, 1500) || JSON.stringify(e).slice(0, 500);
}

export function makeHandler(env, fetchFn = fetch, wait = ms => new Promise(r => setTimeout(r, ms))) {
  const real = tidy(env.MYINVOIS_ENV).toLowerCase() === 'production';
  const host = real ? HOSTS.production : HOSTS.sandbox, site = real ? 'real' : 'test';
  const siteName = real ? 'LHDN’s real site' : 'LHDN’s TEST site';
  const goReal = 'To use the real site, set MYINVOIS_ENV to production in Supabase.';
  const sbUrl = String(env.SUPABASE_URL || '').replace(/\/$/, '');

  async function db(jwt, path, init = {}) {
    const res = await fetchFn(`${sbUrl}/rest/v1/${path}`, {
      ...init,
      headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
    });
    const text = await res.text();
    let body = null; try { body = text ? JSON.parse(text) : null; } catch { body = text; }
    if (!res.ok) throw new Error(errText(body) || `Database error ${res.status}`);
    return body;
  }

  function keysFor(tin) {
    const k = String(tin || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    const own = { id: tidy(env[`MYINVOIS_ID_${k}`]), secret: tidy(env[`MYINVOIS_SECRET_${k}`]), onBehalf: null };
    if (own.id && own.secret) return own;
    const firm = { id: tidy(env.MYINVOIS_CLIENT_ID), secret: tidy(env.MYINVOIS_CLIENT_SECRET), onBehalf: tin };
    return firm.id && firm.secret ? firm : null;
  }

  async function token(tin) {
    const k = keysFor(tin);
    if (!k) throw new Error('MyInvois keys are not set up in Supabase yet (see README, e-Invoice).');
    const ck = `${site}|${k.id}|${k.onBehalf || ''}`, c = tokens.get(ck);
    if (c && c.exp > Date.now() + 60000) return c.token;
    const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
    if (k.onBehalf) headers.onbehalfof = k.onBehalf;
    const res = await fetchFn(`${host}/connect/token`, {
      method: 'POST', headers,
      body: new URLSearchParams({ client_id: k.id, client_secret: k.secret, grant_type: 'client_credentials', scope: 'InvoicingAPI' }).toString(),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.access_token) throw new Error(`MyInvois login failed on ${siteName}: ${errText(body) || res.status}` +
      (k.onBehalf ? ` — check that this company (TIN ${k.onBehalf}) has added GL Future Trend as its intermediary in MyInvois.` : ' — check this company’s own Client ID and Client Secret in Supabase.') +
      (real ? '' : ` Keys from the real site do not work on the test site. ${goReal}`));
    tokens.set(ck, { token: body.access_token, exp: Date.now() + (Number(body.expires_in) || 3600) * 1000 });
    return body.access_token;
  }

  async function api(tin, method, path, payload) {
    const res = await fetchFn(host + path, {
      method,
      headers: { Authorization: `Bearer ${await token(tin)}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: payload ? JSON.stringify(payload) : undefined,
    });
    const text = await res.text();
    let body = null; try { body = text ? JSON.parse(text) : null; } catch { body = text; }
    return { ok: res.ok, status: res.status, body };
  }

  // Fetch LHDN's current state of a document → fields to save on the invoice.
  async function details(tin, uuid) {
    const r = await api(tin, 'GET', `/api/v1.0/documents/${encodeURIComponent(uuid)}/details`);
    if (!r.ok) return { miss: r.status };
    const b = r.body || {}, st = b.status || 'Submitted';
    const steps = ((b.validationResults || {}).validationSteps || []).filter(s => s.status === 'Invalid');
    return { einvStatus: st, einvLong: b.longId || b.longID || '', einvErr: st === 'Invalid' ? errText({ validationSteps: steps }) || 'Rejected by LHDN validation' : '' };
  }

  return async function handle(req) {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
    if (req.method !== 'POST') return reply({ ok: false, error: 'Use POST' }, 405);
    const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (!jwt) return reply({ ok: false, error: 'Please log in again.' }, 401);
    let p; try { p = await req.json(); } catch { return reply({ ok: false, error: 'Bad request' }, 400); }
    const { action, id } = p || {};
    if (!['site', 'submit', 'status', 'cancel'].includes(action) || !id) return reply({ ok: false, error: 'Bad request' }, 400);

    try {
      // Row-level security decides what this person can see.
      const rows = await db(jwt, `recs?id=eq.${encodeURIComponent(id)}&select=id,co,t,data`);
      const rec = rows && rows[0];
      if (!rec || !KINDS[rec.t]) return reply({ ok: false, error: 'Invoice not found, or you have no access to it.' });
      const self = KINDS[rec.t] === 'self';
      if (!(await db(jwt, 'rpc/gl_can_edit', { method: 'POST', body: JSON.stringify({ c: rec.co }) })))
        return reply({ ok: false, error: 'Only users who can edit this company can submit e-Invoices.' });
      const sets = await db(jwt, `recs?co=eq.${encodeURIComponent(rec.co)}&t=eq.set&select=data`);
      const tin = String(((sets && sets[0] && sets[0].data) || {}).tin || '').trim();
      if (!tin) return reply({ ok: false, error: 'Company TIN is missing — fill it in under Staff & Setup.' });
      // Which site this company is connected to, and whether its keys are there (never the keys themselves).
      if (action === 'site') { const k = keysFor(tin); return reply({ ok: true, site, keys: k ? (k.onBehalf ? 'firm' : 'own') : 'none' }); }
      const d = rec.data || {}, wasTest = isTest(d.einvStatus);
      if (real && wasTest && action !== 'submit')
        return reply({ ok: false, site, error: 'This was only a test on LHDN’s TEST site. Press Submit to LHDN to send the real e-Invoice.' });
      let upd = null, out = {};

      if (action === 'submit') {
        if (d.ob) return reply({ ok: false, error: 'Opening balances are not e-Invoiced.' });
        if (d.einvUuid && ['Submitted', 'Valid'].includes(d.einvStatus || 'Valid'))
          return reply({ ok: false, error: `Already sent to LHDN (UUID ${d.einvUuid}). Use Check status.` });
        if (!real && d.einvUuid && !wasTest)
          return reply({ ok: false, site, error: `This invoice already has a real LHDN number (UUID ${d.einvUuid}), so it can’t be used on LHDN’s TEST site. Test with another invoice.` });
        const doc = p.doc, f = docFacts(doc), no = self ? selfNo(d, rec.id) : d.no;
        if (!no || f.no !== no) return reply({ ok: false, error: 'The e-Invoice does not match this invoice number.' });
        if (f.type !== (self ? '11' : '01')) return reply({ ok: false, error: 'The e-Invoice type does not match this record.' });
        if (String((self ? f.buyerTin : f.tin) || '').trim() !== tin)
          return reply({ ok: false, error: `The e-Invoice ${self ? 'buyer' : 'supplier'} TIN does not match this company.` });
        // LHDN wants the issue date/time close to submission (within 72 hours).
        const now = new Date(Date.now() - 60000).toISOString();
        doc.Invoice[0].IssueDate = [{ _: now.slice(0, 10) }];
        doc.Invoice[0].IssueTime = [{ _: now.slice(11, 19) + 'Z' }];
        const json = JSON.stringify(doc);
        const r = await api(tin, 'POST', '/api/v1.0/documentsubmissions/', {
          documents: [{ format: 'JSON', document: b64(json), documentHash: await sha256Hex(json), codeNumber: no }],
        });
        const b = r.body || {}, acc = (b.acceptedDocuments || [])[0], rej = (b.rejectedDocuments || [])[0];
        if (acc && acc.uuid) {
          upd = { einvUuid: acc.uuid, einvSubUid: b.submissionUid || '', einvStatus: 'Submitted', einvErr: '', einvLong: '', einvAt: new Date().toISOString() };
          await wait(2500); // LHDN usually validates within a few seconds
          const x = await details(tin, acc.uuid);
          if (!x.miss) Object.assign(upd, x);
        } else {
          const msg = rej ? errText(rej.error || rej) : errText(b) || `MyInvois replied ${r.status}`;
          upd = { einvStatus: 'Rejected', einvErr: msg, einvAt: new Date().toISOString() };
          if (wasTest) Object.assign(upd, { einvUuid: '', einvLong: '', einvSubUid: '' }); // the old test number must not look real
        }
      } else if (action === 'status') {
        if (!d.einvUuid) return reply({ ok: false, error: 'This invoice has not been sent to LHDN yet.' });
        const x = await details(tin, d.einvUuid);
        if (x.miss) return reply({ ok: false, site, error: `Login to ${siteName} works, but it did not return this document (${x.miss}). ` + (real
          ? 'Try again later. If it still fails, check in MyInvois that this ERP is allowed to view documents.'
          : wasTest ? 'Try again later.' : `An e-Invoice issued on the real site is not there. ${goReal}`) });
        upd = x;
      } else {
        if (!d.einvUuid) return reply({ ok: false, error: 'This invoice has not been sent to LHDN yet.' });
        const reason = String(p.reason || '').trim().slice(0, 300);
        if (!reason) return reply({ ok: false, error: 'Give a reason for cancelling.' });
        const r = await api(tin, 'PUT', `/api/v1.0/documents/state/${encodeURIComponent(d.einvUuid)}/state`, { status: 'cancelled', reason });
        if (!r.ok) return reply({ ok: false, site, error: 'LHDN refused the cancellation: ' + (errText(r.body) || r.status) + ' (cancellation is only allowed within 72 hours of validation).' });
        upd = { einvStatus: 'Cancelled', einvErr: '' };
      }

      // Save only the e-Invoice fields (the lock-date trigger allows these).
      const st = upd.einvStatus, nd = { ...d };
      if (!real) upd.einvStatus = TEST + st;
      for (const k of EINV_KEYS) if (k in upd) nd[k] = upd[k];
      await db(jwt, `recs?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ data: nd }) });
      out = { ok: !['Rejected', 'Invalid'].includes(st), site, status: nd.einvStatus, uuid: nd.einvUuid || '', longId: nd.einvLong || '', error: nd.einvErr || '' };
      return reply(out);
    } catch (e) {
      return reply({ ok: false, site, error: String((e && e.message) || e) });
    }
  };
}

const D = globalThis.Deno;
if (D && D.serve) D.serve(makeHandler(D.env.toObject()));
