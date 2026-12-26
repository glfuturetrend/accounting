// @ts-nocheck
// GL Accounting — submit e-Invoices to LHDN MyInvois.
//
// Runs as a Supabase Edge Function named "myinvois". The browser sends the
// invoice it built (einvoice.js); this function checks the person may edit
// that company, logs in to MyInvois with keys kept only in Supabase secrets,
// submits it, and saves the UUID / status back on the invoice.
//
// Secrets (Supabase → Edge Functions → Secrets):
//   MYINVOIS_ENV            (optional) "production" = only ever use LHDN's real site
//   MYINVOIS_CLIENT_ID      } one set for GL Future Trend as intermediary:
//   MYINVOIS_CLIENT_SECRET  } submits on behalf of each company's TIN
//   MYINVOIS_ID_<TIN> / MYINVOIS_SECRET_<TIN>   (optional) a company's own
//                           ERP keys; used instead, without "on behalf of"
// Spaces and line breaks pasted together with a value are ignored.
//
// Which LHDN site? LHDN gives separate keys for its real site and its test site (sandbox),
// and keys from one never work on the other. So the keys decide: the real site is tried
// first, then the test site, and the one that accepts the keys is used.
//
// SUPABASE_URL and SUPABASE_ANON_KEY are provided by Supabase.
//
// Every answer about an invoice says which site was used (site: "real" or "test").
// A result from the test site is saved as "Test: Valid", "Test: Rejected" …, so it
// never counts as a real e-Invoice and the invoice can still be sent for real.
//
// Never sent twice: before sending, the invoice is marked "Sending" (only one person or window can
// do that at a time) and LHDN's real site is asked whether it already has a document with this number.
// If the answer is lost on the way, it stays "Sending" and the next Submit asks LHDN first again.
//
// Written as plain JavaScript (valid TypeScript) so the tests run in Node.

const SITES = {
  real: { host: 'https://api.myinvois.hasil.gov.my', name: 'LHDN’s real site' },
  test: { host: 'https://preprod-api.myinvois.hasil.gov.my', name: 'LHDN’s TEST site' },
};
const EINV_KEYS = ['einvUuid', 'einvLong', 'einvStatus', 'einvErr', 'einvSubUid', 'einvAt'];
const SENDING = 'Sending', HOLD = 120000; // a send still marked after two minutes was cut off
const tokens = new Map(); // site and key → { token, exp }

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
  return { no: val(inv.ID), tot: Number(val((((inv.LegalMonetaryTotal || [])[0]) || {}).PayableAmount)), rate: Number(val((((inv.TaxExchangeRate || [])[0]) || {}).CalculationRate)) || 0, type: val(inv.InvoiceTypeCode), tin: tinOf('AccountingSupplierParty'), buyerTin: tinOf('AccountingCustomerParty') };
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
  return parts.join(' · ').slice(0, 1500) || (Object.keys(e).length ? JSON.stringify(e).slice(0, 500) : '');
}

// log() gets short lines like "own keys, real site: accepted" for the Supabase log. Never a key.
export function makeHandler(env, fetchFn = fetch, wait = ms => new Promise(r => setTimeout(r, ms)), log = () => {}) {
  const tryOrder = tidy(env.MYINVOIS_ENV).toLowerCase() === 'production' ? ['real'] : ['real', 'test'];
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

  // Log in for this company → { site: 'real' | 'test', token }. Throws a message that says what to do when LHDN refuses the keys.
  async function connect(tin) {
    const k = keysFor(tin);
    if (!k) throw new Error('MyInvois keys are not set up in Supabase yet (see README, e-Invoice).');
    const ck = site => `${site}|${k.id}|${k.onBehalf || ''}`, whose = k.onBehalf ? 'firm keys' : 'own keys';
    for (const site of tryOrder) { const c = tokens.get(ck(site)); if (c && c.exp > Date.now() + 60000) return { tin, site, token: c.token, ck: ck(site) }; }
    const headers = { 'Content-Type': 'application/x-www-form-urlencoded' }, said = [];
    if (k.onBehalf) headers.onbehalfof = k.onBehalf;
    for (const site of tryOrder) {
      const down = why => { if (!said.length) throw new Error(`${SITES[site].name} is busy or can’t be reached (${why}). Please try again in a few minutes.`); said.push(`${SITES[site].name}: ${why}`); };
      let res; try { res = await fetchFn(`${SITES[site].host}/connect/token`, {
        method: 'POST', headers,
        body: new URLSearchParams({ client_id: k.id, client_secret: k.secret, grant_type: 'client_credentials', scope: 'InvoicingAPI' }).toString(),
      }); } catch (e) { log(`${whose}, ${site} site: no connection`); down('no connection'); continue; }
      const body = await res.json().catch(() => ({}));
      if (res.ok && body.access_token) {
        log(`${whose}, ${site} site: accepted`);
        tokens.set(ck(site), { token: body.access_token, exp: Date.now() + (Number(body.expires_in) || 3600) * 1000 });
        return { tin, site, token: body.access_token, ck: ck(site) };
      }
      const why = errText(body) || String(res.status);
      log(`${whose}, ${site} site: ${why}`);
      if (res.status === 429 || res.status >= 500) down(res.status); else said.push(`${SITES[site].name}: ${why}`);
    }
    const T = String(tin).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    throw new Error(`LHDN did not accept the login (${said.join('; ')}). ` + (k.onBehalf
      ? `Check that this company (TIN ${k.onBehalf}) has added GL Future Trend as its intermediary in MyInvois.`
      : `This company’s own Client ID and Client Secret are wrong or have expired. In MyInvois make a new secret (Taxpayer Profile → Representatives → ERP), then save both again in Supabase as MYINVOIS_ID_${T} and MYINVOIS_SECRET_${T}.` + (k.id === k.secret ? ' The Client ID and the Client Secret saved there now are the same.' : '')));
  }

  async function api(con, method, path, payload) {
    const send = async () => { try { return await fetchFn(SITES[con.site].host + path, {
      method,
      headers: { Authorization: `Bearer ${con.token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: payload ? JSON.stringify(payload) : undefined,
    }); } catch { throw new Error(`${SITES[con.site].name} did not answer. Please try again in a few minutes.`); } };
    let res = await send();
    if (res.status === 401) { // the kept login is no longer accepted: log in once more
      tokens.delete(con.ck); const c = await connect(con.tin);
      if (c.site === con.site) { Object.assign(con, c); res = await send(); }
    }
    let text = ''; try { text = await res.text(); } catch { throw new Error(`${SITES[con.site].name} did not answer. Please try again in a few minutes.`); }
    let body = null; try { body = text ? JSON.parse(text) : null; } catch { body = text; }
    return { ok: res.ok, status: res.status, body };
  }

  // Save e-Invoice fields on the newest copy of the record, so a payment or note saved meanwhile is never lost.
  // check(data) may stop it with a message. Returns { stop } or the saved { data }.
  async function save(jwt, id, upd, check) {
    for (let i = 0; ; i++) {
      let why = 'it was changed at the same time';
      try {
        const rows = await db(jwt, `recs?id=eq.${encodeURIComponent(id)}&select=data`), d = (rows && rows[0] && rows[0].data) || null;
        if (!d) return { stop: 'Invoice not found, or you have no access to it.' };
        const stop = check && check(d); if (stop) return { stop };
        const nd = { ...d }; for (const k of EINV_KEYS) if (k in upd) nd[k] = upd[k];
        nd.u = Math.max(Date.now(), (Number(d.u) || 0) + 1); // the change stamp every open window looks at
        const done = await db(jwt, `recs?id=eq.${encodeURIComponent(id)}&data-%3E%3Eu=${d.u == null ? 'is.null' : 'eq.' + encodeURIComponent(d.u)}&select=id`,
          { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ data: nd }) });
        if (done && done.length) return { data: nd };
      } catch (e) { why = String((e && e.message) || e); }
      if (i >= 3) throw new Error(`Could not save the e-Invoice result on this record (${why}).`);
      await wait(500 * (i + 1));
    }
  }

  // The live e-Invoice LHDN already has with this number, sent by this company in the last 30 days, or since a given time.
  // null = none, undefined = LHDN could not say.
  // LHDN's text search finds nothing for a number with a dash (I-10433), but does find a part of it (10433).
  async function find(con, no, self, since) {
    const at = ms => new Date(ms).toISOString().slice(0, 19) + 'Z', now = Date.now(), from = Date.parse(since || '');
    const part = String(no).split(/[^A-Za-z0-9]+/).filter(x => /\d/.test(x)).reduce((a, x) => (x.length >= a.length ? x : a), '');
    const q = new URLSearchParams({ submissionDateFrom: at(from > now - 30 * 864e5 ? from - 10 * 6e4 : now - 30 * 864e5), submissionDateTo: at(now + 6e4), pageSize: '100', ...(from || !part ? {} : { searchQuery: part }) });
    let r; try { r = await api(con, 'GET', `/api/v1.0/documents/search?${q}`); } catch { return undefined; }
    if (!r.ok || !r.body || !Array.isArray(r.body.result)) { log(`search: ${r.status}`); return undefined; }
    const T = v => String(v || '').trim().toUpperCase(), tin = T(con.tin);
    return r.body.result.find(x => T(x.internalId) === T(no) && ['Valid', 'Submitted'].includes(x.status) && /self/i.test(x.typeName || '') === !!self
      && [x.supplierTIN, x.supplierTin, x.issuerTIN, x.issuerTin, x.buyerTIN, x.buyerTin, x.receiverTIN, x.receiverTin].some(v => T(v) === tin)) || (r.body.result.length >= 100 ? undefined : null);
  }

  // Fetch LHDN's current state of a document → fields to save on the invoice.
  async function details(con, uuid) {
    const r = await api(con, 'GET', `/api/v1.0/documents/${encodeURIComponent(uuid)}/details`);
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
    const { action, id } = p || {}; let site;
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
      const k = keysFor(tin), keys = k ? (k.onBehalf ? 'firm' : 'own') : 'none';
      // Log in once, on the site that accepts the keys. From here "real" says which site that is.
      let con = null, real = false;
      const login = async () => { con = await connect(tin); site = con.site; real = site === 'real'; };
      // Is this company connected, and to which site? Only logs in: nothing about the invoice is sent, and the keys are never shown.
      if (action === 'site') {
        if (!k) return reply({ ok: true, site: '', keys });
        try { await login(); } catch (e) { return reply({ ok: false, keys, refused: String((e && e.message) || e) }); }
        return reply({ ok: true, site, keys });
      }
      const d = rec.data || {}, wasTest = isTest(d.einvStatus), at = new Date().toISOString(), ticket = 'send-' + crypto.randomUUID();
      const blocked = x => x.einvUuid && ['Submitted', 'Valid'].includes(x.einvStatus || 'Valid') ? `Already sent to LHDN (UUID ${x.einvUuid}). Use Check status.`
        : x.einvStatus === SENDING && x.einvSubUid !== ticket && Date.now() - Date.parse(x.einvAt) < HOLD ? 'This e-Invoice is being sent to LHDN right now. Wait two minutes, then open it again.' : '';
      if (action === 'submit') {
        if (d.ob) return reply({ ok: false, error: 'Opening balances are not e-Invoiced.' });
        if (d.cancelled) return reply({ ok: false, error: 'This invoice is cancelled here, so it is not sent to LHDN.' });
        const stop = blocked(d); if (stop) return reply({ ok: false, error: stop });
        // The e-Invoice was built from the copy in the browser. It must be the copy saved here.
        if (p.u && d.u && Number(p.u) !== Number(d.u)) return reply({ ok: false, stale: true, error: 'This record was changed after the page was opened. The newest version is loaded now: check it, then submit again.' });
        if (rec.t === 'sale') {
          const cons = await db(jwt, `recs?co=eq.${encodeURIComponent(rec.co)}&t=eq.ceinv&data-%3Esales=cs.${encodeURIComponent(JSON.stringify([rec.id]))}&select=no:data-%3E%3Eno,s:data-%3E%3EeinvStatus,u:data-%3E%3EeinvUuid`);
          const c = (cons || []).find(x => x.u && ['Submitted', 'Valid'].includes(x.s || 'Valid'));
          if (c) return reply({ ok: false, error: `This sale is already in consolidated e-Invoice ${c.no}, which was sent to LHDN.` });
        }
      } else if (!d.einvUuid) return reply({ ok: false, error: d.einvStatus === SENDING ? 'The last try was cut off. Press Submit to LHDN again: LHDN is asked first whether it already has this e-Invoice.' : 'This invoice has not been sent to LHDN yet.' });
      await login();
      if (real && wasTest && action !== 'submit')
        return reply({ ok: false, site, error: 'This was only a test on LHDN’s TEST site. Press Submit to LHDN to send the real e-Invoice.' });
      const label = st => (real ? st : TEST + st);
      let upd = null;

      if (action === 'submit') {
        if (!real && d.einvUuid && !wasTest)
          return reply({ ok: false, site, error: `This invoice already has a real LHDN number (UUID ${d.einvUuid}), so it can’t be used on LHDN’s TEST site. Test with another invoice.` });
        const doc = p.doc, f = docFacts(doc), no = self ? selfNo(d, rec.id) : d.no;
        if (!no || f.no !== no) return reply({ ok: false, error: 'The e-Invoice does not match this invoice number.' });
        if (f.type !== (self ? '11' : '01')) return reply({ ok: false, error: 'The e-Invoice type does not match this record.' });
        if (String((self ? f.buyerTin : f.tin) || '').trim() !== tin)
          return reply({ ok: false, error: `The e-Invoice ${self ? 'buyer' : 'supplier'} TIN does not match this company.` });

        // Mark it "Sending". Only one window can do this; the others are told to wait.
        const NONE = { einvUuid: '', einvLong: '', einvSubUid: '', einvErr: '' };
        const before = { ...NONE, einvStatus: d.einvStatus || '', einvAt: d.einvAt || '' }; for (const k of EINV_KEYS) if (d[k] != null) before[k] = d[k];
        const mine = await save(jwt, id, { ...NONE, einvStatus: SENDING, einvAt: at, einvSubUid: ticket }, blocked);
        if (mine.stop) return reply({ ok: false, site, error: mine.stop });
        const putBack = async error => { await save(jwt, id, before).catch(() => {}); return reply({ ok: false, site, error }); };
        const UNSURE = 'Do not send it another way. Wait two minutes, then press Submit to LHDN again: LHDN is asked first whether it already has this e-Invoice, so it is never sent twice.';
        const known = x => ({ ...NONE, einvUuid: x.uuid, einvSubUid: x.submissionUid || x.submissionUID || '', einvStatus: 'Submitted', einvAt: x.dateTimeReceived || at });
        // Another amount at LHDN? LHDN gives its totals in RM, so a foreign-currency invoice is also compared at its own rate.
        const near = t => Math.abs(t - f.tot) <= 0.01 || (f.rate > 0 && Math.abs(t - f.tot * f.rate) <= 0.05 + f.rate * 0.01);
        const other = x => { const t = [x.totalPayableAmount, x.totalNetAmount].map(Number).find(n => isFinite(n)); return isFinite(f.tot) && t !== undefined && !near(t) ? t : null; };
        const differs = (x, t) => `LHDN already has e-Invoice ${no} from this company for ${t.toFixed(2)} (UUID ${x.uuid}), but here it is ${f.tot.toFixed(2)}. Nothing was sent. Cancel that one in MyInvois, or give this one another number.`;

        let have = real ? await find(con, no, self, d.einvStatus === SENDING ? d.einvAt : '') : null;
        if (have === undefined && d.einvStatus === SENDING) return putBack('The last try was cut off, and LHDN can’t tell right now whether it already has this e-Invoice. Nothing was sent. Please try again in a few minutes, or look it up in MyInvois.');
        if (have && other(have) !== null) return putBack(differs(have, other(have)));
        if (have) { log('already at LHDN'); upd = known(have); }
        else {
          // LHDN wants the issue date/time close to submission (within 72 hours).
          const now = new Date(Date.now() - 60000).toISOString();
          doc.Invoice[0].IssueDate = [{ _: now.slice(0, 10) }];
          doc.Invoice[0].IssueTime = [{ _: now.slice(11, 19) + 'Z' }];
          const json = JSON.stringify(doc);
          let r = null, lost = '';
          try { r = await api(con, 'POST', '/api/v1.0/documentsubmissions/', {
            documents: [{ format: 'JSON', document: b64(json), documentHash: await sha256Hex(json), codeNumber: no }],
          }); if (r.status >= 500) lost = String(r.status); } catch { lost = 'no answer'; }
          const b = (r && r.body) || {}, acc = (b.acceptedDocuments || [])[0], rej = (b.rejectedDocuments || [])[0], st = r ? r.status : 0;
          log(`submit: ${lost || st}${acc ? ' accepted' : rej ? ' rejected' : ''}`);
          if (acc && acc.uuid) upd = { ...NONE, einvUuid: acc.uuid, einvSubUid: b.submissionUid || '', einvStatus: 'Submitted', einvAt: at };
          else if (lost || (st === 422 && !rej)) { // it may have arrived all the same, or LHDN says it is a repeat
            await wait(3000); have = real ? await find(con, no, self, at) : null;
            if (have && other(have) === null) upd = known(have);
            else if (lost) return reply({ ok: false, site, error: `${SITES[site].name} did not confirm (${lost}). It may or may not have received this e-Invoice. ${UNSURE}` });
          }
          if (!upd) {
            const msg = errText(rej ? rej.error || rej : b);
            if (!rej && ![400, 413, 422].includes(st)) return putBack(st === 429 ? 'LHDN is busy (too many requests). Nothing was sent. Please try again in a few minutes.' : `LHDN did not take it (${msg || st}). Nothing was sent. Please try again in a few minutes.`);
            // Refused. The number of an old test must not look like a real one.
            upd = { ...(wasTest ? NONE : before), einvStatus: 'Rejected', einvErr: msg || `MyInvois replied ${st}`, einvAt: at };
          }
        }
        if (upd.einvStatus === 'Submitted') {
          // Save the number at once, before anything else can go wrong.
          try { await save(jwt, id, { ...upd, einvStatus: label('Submitted') }); }
          catch (e) { return reply({ ok: false, site, error: `LHDN has accepted this e-Invoice (UUID ${upd.einvUuid}), but it could not be saved here. ${UNSURE}` }); }
          await wait(2500); // LHDN usually validates within a few seconds
          const x = await details(con, upd.einvUuid).catch(() => ({ miss: 0 }));
          if ('miss' in x) return reply({ ok: true, site, status: label('Submitted'), uuid: upd.einvUuid, longId: '', error: '' });
          upd = { ...upd, ...x };
        }
      } else if (action === 'status') {
        const x = await details(con, d.einvUuid);
        if ('miss' in x) return reply({ ok: false, site, error: `Login to ${SITES[site].name} works, but it did not return this document (${x.miss}). ` + (real
          ? 'Try again later. If it still fails, check in MyInvois that this ERP is allowed to view documents.'
          : wasTest ? 'Try again later.' : `The keys saved in Supabase are for the test site, and an e-Invoice issued on the real site is not there. Save this company’s Client ID and Client Secret from the real MyInvois site.`) });
        upd = x;
      } else {
        const reason = String(p.reason || '').trim().slice(0, 300);
        if (!reason) return reply({ ok: false, error: 'Give a reason for cancelling.' });
        const r = await api(con, 'PUT', `/api/v1.0/documents/state/${encodeURIComponent(d.einvUuid)}/state`, { status: 'cancelled', reason });
        if (r.status === 429 || r.status >= 500) return reply({ ok: false, site, error: `LHDN is busy (${r.status}). Press Check status to see whether it was cancelled, then try again.` });
        if (!r.ok) return reply({ ok: false, site, error: 'LHDN refused the cancellation: ' + (errText(r.body) || r.status) + ' (cancellation is only allowed within 72 hours of validation).' });
        upd = { einvStatus: 'Cancelled', einvErr: '' };
      }

      // Save only the e-Invoice fields (the lock-date trigger allows these).
      const st = upd.einvStatus, x = await save(jwt, id, { ...upd, einvStatus: label(st) }), nd = x.data;
      if (!nd) return reply({ ok: false, site, error: x.stop });
      const out = { ok: !['Rejected', 'Invalid'].includes(st), site, status: nd.einvStatus, uuid: nd.einvUuid || '', longId: nd.einvLong || '', error: nd.einvErr || '' };
      return reply(out);
    } catch (e) {
      return reply({ ok: false, site, error: String((e && e.message) || e) });
    }
  };
}

const D = globalThis.Deno;
if (D && D.serve) D.serve(makeHandler(D.env.toObject(), fetch, undefined, m => console.log('[myinvois] ' + m)));
