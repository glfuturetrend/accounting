const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const { jsPDF } = require(path.join(root, 'jspdf.umd.min.js'));
const fresh = () => { const f = path.join(root, 'pdfcjk.js'); delete require.cache[require.resolve(f)]; const C = require(f); C.asked = []; C.get = async u => { C.asked.push(u.split('?')[0]); const b = fs.readFileSync(path.join(root, u.split('?')[0])); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }; return C; };
const doc = (C, draw, pack = true) => C.make((bad, small) => { const d = C.wrap(new jsPDF(Object.assign({ unit: 'mm', format: 'a4' }, small && pack ? { compress: true } : {})), bad); draw(d); return d; });

test('a PDF without Chinese is exactly the same and fetches nothing', async () => {
  const C = fresh(), draw = d => { d.setFont('helvetica', 'bold'); d.text('Invoice — RM 1,234.50 · “ok” € é', 14, 20); d.splitTextToSize('A long English sentence that needs more than one line here.', 40).forEach((l, i) => d.text(l, 14, 30 + i * 5)); d.text('right', 196, 60, { align: 'right' }); };
  const a = await doc(C, draw), b = new jsPDF({ unit: 'mm', format: 'a4' }); draw(b);
  const strip = d => d.output().replace(/\/CreationDate \([^)]*\)/, '').replace(/\/ID \[[^\]]*\]/, '');
  assert.equal(strip(a), strip(b)); assert.deepEqual(C.asked, []);
});
test('Chinese gets a font inside the PDF; bold and rare characters only when used', async () => {
  const C = fresh(); let d = await doc(C, d => { d.setFont('helvetica', 'normal'); d.text('银河美味海鲜冷气酒家', 14, 20); });
  assert.deepEqual(C.asked, ['fonts/cjk-regular.ttf']); assert.match(d.output(), /BaseFont ?\/cjk-n/);
  d = await doc(C, d => { d.setFont('helvetica', 'bold'); d.text('陳小喆', 14, 20); }); assert.deepEqual(C.asked, ['fonts/cjk-regular.ttf', 'fonts/cjk-bold.ttf']);
  d = await doc(C, d => { d.setFont('helvetica', 'normal'); d.text('刘䶮', 14, 20); }); assert.equal(C.asked[2], 'fonts/cjk-rare.ttf'); assert.match(d.output(), /BaseFont ?\/cjk-x/);
  assert.ok(d.output('arraybuffer').byteLength < 250000);
});
test('the everyday font has the names and words used in Malaysia', async () => {
  const C = fresh(); await C.load(['n', 'b']);
  for (const c of '银銀河美味海鲜鮮冷气氣酒家邱翠花自助火锅鍋馆館农農湖南菜陈陳黄黃叶葉郑鄭刘劉谢謝蔡颜顏喆堃淼鑫祎彣珺燊鋆茨厂廠街巴刹甘榜峇迪粿条條炒肉骨茶嘅嚟佢冇啲咗喺嘢，。、；：？！（）【】《》「」￥％①②③★→✓あカ') for (const k of ['n', 'b']) assert.ok(C.has[k][c.charCodeAt(0)], k + ' lacks ' + c);
});
test('line breaks: within the width, nothing lost, no line starts with a comma or a closing mark', async () => {
  const C = fresh(); await C.load(['n']); const d = C.wrap(new jsPDF({ unit: 'mm', format: 'a4' })); d.setFontSize(9);
  const t = '请在收货时检查货物（ACP 4mm 1250 x 3560），如有短缺或损坏，请在三天内通知我们；逾期恕不接受。'.repeat(5), nospace = s => s.replace(/\s/g, '');
  for (const w of [12, 25, 60, 182]) { const L = d.splitTextToSize(t, w); assert.equal(nospace(L.join('')), nospace(t)); L.forEach((l, i) => { assert.ok(d.getTextWidth(l) <= w + 0.01, w + ': ' + l); if (i) assert.doesNotMatch(l, /^[，。；：）]/); assert.doesNotMatch(l, /（$/); }); }
  assert.equal(d.splitTextToSize('银河 ' + 'x'.repeat(200), 30).every(l => d.getTextWidth(l) <= 30.01), true);
});
test('emoji, signs and scripts without a font never leave wrong letters', async () => {
  const C = fresh(); assert.equal(C.tidy('ok 🎉👍🏽 done\u200B'), 'ok  done'); assert.equal(C.toStd('a → b ≥ 5 ✓'), 'a > b >= 5 OK');
  assert.equal(C.tidy('✔ 已付 ✅ 完成 ❌ 取消 ⭐ ★'), 'OK 已付 OK 完成 x 取消  ★'); assert.equal(C.tidy('2⅛ inch ⅓ 10⁶ m² ½'), '2 1/8 inch 1/3 10^6 m² ½');
  assert.equal(C.tidy('10²⁴ 10¹⁵ 10⁻³ Wm⁻²K⁻¹ 10¹² note¹²'), '10^24 10^15 10^-3 Wm^-2K^-1 10¹² note¹²');
  await doc(C, d => { d.text('✅ Paid ❤ → KL', 14, 20); }); assert.deepEqual(C.asked, []);
  await doc(C, d => { d.text('தமிழ் 🎉 → ok', 14, 20); }); assert.deepEqual(C.asked, []);
});
test('no internet: question marks instead of wrong letters, and the next PDF tries again', async () => {
  const C = fresh(), get = C.get; C.get = async () => { throw new Error('offline'); };
  let d = await doc(C, d => d.text('银河 cafe', 14, 20), false); assert.deepEqual([...d.__failed], ['n']); assert.match(d.output(), /\(\?\? cafe\)/);
  C.get = get; d = await doc(C, d => d.text('银河 cafe', 14, 20)); assert.equal(d.__failed.size, 0); assert.match(d.output(), /cjk-n/);
});
test('reports drawn in one go fetch first; a stopped PDF gives nothing back', async () => {
  let C = fresh(); assert.equal((await C.prep('{"a":"plain text é €"}')).size, 0); assert.deepEqual(C.asked, []);
  await C.prep('{"a":"十一月 刘䶮"}'); assert.deepEqual(C.asked.sort(), ['fonts/cjk-bold.ttf', 'fonts/cjk-rare.ttf', 'fonts/cjk-regular.ttf']);
  C = fresh(); assert.equal(await C.make(() => { const d = C.wrap(new jsPDF()); d.text('银', 10, 10); return d; }, null, () => false), null);
});
test('signs are as wide when measured as when drawn, so no line is too long', async () => {
  const C = fresh(); await C.load(['n', 'b']); const d = C.wrap(new jsPDF({ unit: 'mm', format: 'a4' }));
  for (const st of ['normal', 'bold']) { d.setFont('helvetica', st); d.setFontSize(9);
    for (const t of ['运输 吉隆坡→怡保→槟城→北海→新山→马六甲→芙蓉→加影→莎亚南→巴生→吉隆坡'.repeat(3), '● 安装铝板 ● 清理现场 ■ 运走垃圾 ≥ 5 件 '.repeat(4)])
      for (const w of [20, 47, 80, 182]) d.splitTextToSize(t, w).forEach(l => assert.ok(d.getTextWidth(l) <= w + 0.01, w + ': ' + l)); }
});
test('Chinese after a long English text starts where the English really ends', async () => {
  const C = fresh(); await C.load(['n', 'b']); const { PDFDocument, StandardFonts } = require(path.join(root, 'pdf-lib.min.js')), P = await PDFDocument.create();
  for (const [st, f] of [['normal', StandardFonts.Helvetica], ['bold', StandardFonts.HelveticaBold]]) {
    const F = await P.embedFont(f), d = C.wrap(new jsPDF({ unit: 'mm', format: 'a4' })); d.setFont('helvetica', st); d.setFontSize(10);
    for (const t of ['Petrol, toll and parking for the site visit on 5 March 2026 (', 'GOLDEN FUTURE BUILDING MATERIALS SDN BHD 0123456789 & Co. “ok” — é ']) {
      const own = d.getTextWidth(t + '银') - d.getTextWidth('银'), real = Array.from(t).reduce((a, c) => a + F.widthOfTextAtSize(c, 10), 0) * 25.4 / 72; assert.ok(Math.abs(own - real) < 0.02, st + ' ' + own + ' ' + real); } }
});
test('the user can stop, try again, or print without the letters', async () => {
  const ui = a => ({ n: 0, asked: 0, open() { this.n++; return new Promise(ok => { this.stop = ok; }); }, now() {}, ask() { this.asked++; return Promise.resolve(a.shift()); }, close() { this.n--; } });
  const draw = d => d.text('银河 cafe', 14, 20), mk = (C, u) => C.make((bad, small) => { const d = C.wrap(new jsPDF({ unit: 'mm', format: 'a4' }), bad); draw(d); return d; }, u);
  let C = fresh(), get = C.get, u = ui(['stop']); C.get = async () => { throw new Error('offline'); }; assert.equal(await mk(C, u), null); assert.equal(u.n, 0);
  u = ui(['plain']); assert.match((await mk(C, u)).output(), /\(\?\? cafe\)/);
  u = ui(['again', 'again']); let i = 0; C.get = async x => { if (++i < 3) throw new Error('offline'); return get(x); }; assert.match((await mk(C, u)).output(), /cjk-n/); assert.equal(u.asked, 2); assert.equal(u.n, 0);
  C = fresh(); C.get = () => new Promise(() => {}); u = ui([]); const p = mk(C, u); await new Promise(r => setTimeout(r, 20)); u.stop(); assert.equal(await p, null); assert.equal(u.n, 0);
});
