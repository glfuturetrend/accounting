// Claims in a foreign currency: the app, the claim link page and the database accept the same currencies.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const list = (s, re) => s.match(re)[1].match(/[A-Z]{3}/g);
test('the same currencies everywhere', () => {
  const app = list(read('index.html'), /const FXCURS=\[([^\]]+)\]/);
  assert.ok(app.length > 20);
  assert.deepEqual(list(read('claim.html'), /const CUR=\[([^\]]+)\]/), app);
  assert.deepEqual(list(read('sql/42-claim-currency.sql'), /fc = any \(array\[([^\]]+)\]/), app);
});
test('the claim link sends the boxes the database function has', () => {
  const sql = read('sql/42-claim-currency.sql'), page = read('claim.html');
  const args = sql.match(/gl_staff_claim_send\(([^)]*default[^)]*)\) returns/)[1].split(',').map(x => x.trim().split(' ')[0]).sort();
  const sent = page.match(/rpc\('gl_staff_claim_send',\{([^}]*)\}/)[1].split(',').map(x => x.split(':')[0].trim()).sort();
  assert.deepEqual(sent, args);
});
