// The portal must open and lock what the website's plan table says.
const { test } = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = read('index.html'), site = read('tools/site_build.js');
const NEED = Function('return ' + html.match(/const PLAN_NEED=(\{.*?\]\});/s)[1])(), LVL = Function('return ' + html.match(/const PLAN_LVL=(\{.*?\})/)[1])();
const USERS = Function('return ' + html.match(/const PLAN_USERS=(\{.*?\});/)[1])(), CMP = Function('return ' + site.match(/const CMP = (\[[\s\S]*?\n\]);/)[1])();
const PLANS = Function('return ' + site.match(/const PLANS = (\[[\s\S]*?\n\]);/)[1])(), IDS = ['bronze', 'silver', 'gold', 'platinum', 'diamond'];
// website row -> the portal pages it stands for
const ROWS = {
  'Quotations, invoices and customer payments': ['quotes', 'sorders', 'sales', 'crec', 'dos', 'cnotes', 'customers'],
  'Purchases, supplier bills and expenses': ['suppliers', 'pos', 'purchase', 'spay', 'expenses'],
  'Profit and loss, balance sheet and aging': ['pl', 'bs', 'ar', 'ap'],
  'Bank statement match and reconciliation': ['bank', 'bkrec'], 'General ledger, trial balance and journals': ['gl', 'tb', 'jv'], 'Fixed assets': ['fa', 'fadep'],
  'More than one bank account': ['banks2'], 'Branches, with profit for each': ['branches', 'brpl'], 'Audit pack': ['auditpack'], 'LHDN e-Invoice': ['einv', 'einvcons', 'einvsb'], 'SST-02': ['sst'],
  'Payroll with EPF, SOCSO, EIS and PCB files': ['payroll', 'bonus', 'statfiles'], 'Leave, claims, attendance and HR letters': ['leave', 'claims', 'attend', 'letters'],
  'Stock': ['stock', 'stockmv', 'stkval', 'stkcard', 'stklots'], 'Appointments': ['appt', 'bkdays', 'members', 'usage'], 'Projects': ['projects', 'fab'], 'Delivery portal': ['dvp'],
};
const open = (id, k) => { const n = Object.keys(NEED).find(p => NEED[p].includes(k)); return !n || LVL[id] >= LVL[n] };
test('every feature row of the website table matches the portal, plan by plan', () => {
  const rows = CMP.filter(r => r.length > 1 && !['Users in total', 'Accountant log-ins', 'Clerk log-ins', 'Work done by our accountants'].includes(r[0]));
  assert.deepStrictEqual(rows.map(r => r[0]).sort(), Object.keys(ROWS).sort());
  for (const r of rows) for (const k of ROWS[r[0]]) IDS.forEach((id, i) => assert.strictEqual(open(id, k), r[i + 1] === 1, `${id}: ${k} (${r[0]})`));
});
test('nothing is locked that the website does not say is locked', () => {
  const all = Object.values(ROWS).flat(); for (const k of Object.values(NEED).flat()) assert.ok(all.includes(k), k + ' is locked but is in no website row');
});
test('locked pages exist in the portal', () => {
  const views = html.match(/const VIEWS=(\[\[.*?\]\]);/)[1]; for (const k of Object.values(NEED).flat()) if (!['einv', 'banks2', 'dvp'].includes(k)) assert.ok(views.includes(`['${k}',`), k);
});
test('users and prices match the website', () => {
  const row = n => CMP.find(r => r[0] === n);
  IDS.forEach((id, i) => { const [a, c] = USERS[id]; assert.deepStrictEqual([String(a + c), String(a), String(c)], ['Users in total', 'Accountant log-ins', 'Clerk log-ins'].map(n => row(n)[i + 1]), id);
    const say = `${a + c} users: ${a} accountant${a > 1 ? 's' : ''}, ${c} clerk${c > 1 ? 's' : ''}`; assert.ok(PLANS.find(p => p.id === id).l.includes(say), id + ' card: ' + say);
    assert.ok(new RegExp(`\\['${id}',[^\\]]*· ${a + c} users'`).test(html), id + ' in PLANS') });
  const RM = Function('return ' + html.match(/PLAN_RM=(\{.*?\})/)[1])(); for (const k in RM) assert.strictEqual(RM[k], PLANS.find(p => p.id === k).m);
  for (const p of PLANS) assert.ok(new RegExp(`\\['${p.id}','${p.n}','[^']*${p.m.replace(' ', ' ')} / month`).test(html), p.n + ' price');
});
