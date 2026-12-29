/* OMNIME ACCOUNTING — Audit Pack.
   One button builds every ledger and report for the period, each as a PDF and an Excel file,
   plus the supporting documents, the change log (audit trail), a README and a fingerprint (SHA-256) list.
   The figures are collected inside the portal (apCollect in index.html); this file turns them into files.
   It has no portal dependencies, so the same code runs in the browser and in Node for checking. */
(function (root) {
'use strict';

/* ================= Part 2: builders (no portal globals) ================= */
const APB = {};
const enc = s => new TextEncoder().encode(s);
const r2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const fmN = n => { n = Number(n) || 0; return (n < -0.004 ? '-' : '') + Math.abs(r2(n)).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
const dmy = s => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(s || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : String(s || ''); };
const xmlEsc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
APB.fmN = fmN; APB.dmy = dmy;

/* --- ZIP (stored, no compression; Excel and Windows open it fine) --- */
const CRCT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRCT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
APB.zip = function (files) {
  const parts = [], cen = []; let off = 0; const d = new Date();
  const dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
  for (const f of files) {
    const nm = enc(f.name), dat = typeof f.data === 'string' ? enc(f.data) : f.data, c = crc32(dat);
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(10, dt, true); h.setUint16(12, dd, true); h.setUint32(14, c, true); h.setUint32(18, dat.length, true); h.setUint32(22, dat.length, true); h.setUint16(26, nm.length, true);
    const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(12, dt, true); ch.setUint16(14, dd, true); ch.setUint32(16, c, true); ch.setUint32(20, dat.length, true); ch.setUint32(24, dat.length, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
    parts.push(new Uint8Array(h.buffer), nm, dat); cen.push(new Uint8Array(ch.buffer), nm); off += 30 + nm.length + dat.length;
  }
  const csz = cen.reduce((t, x) => t + x.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csz, true); e.setUint32(16, off, true);
  const all = [...parts, ...cen, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((t, x) => t + x.length, 0)); let p = 0; for (const x of all) { out.set(x, p); p += x.length; }
  return out;
};

/* --- Excel (.xlsx) --- */
const colL = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
const xlDate = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(s || '')); if (!m) return null; return (Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 864e5; };
const sheetName = (s, used) => { let n = String(s).replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31).trim() || 'Sheet'; let k = n, i = 2; while (used.has(k.toLowerCase())) k = n.slice(0, 28) + ' ' + i++; used.add(k.toLowerCase()); return k; };
function sheetXml(rep, pack) {
  // styles: 0 normal · 1 bold · 2 number · 3 bold number · 4 date · 5 title · 6 grey note · 7 header
  const rows = [], cols = rep.cols;
  const cell = (r, c, v, s) => {
    const ref = colL(c) + r;
    if (v === null || v === undefined || v === '') return s ? `<c r="${ref}" s="${s}"/>` : '';
    if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}" s="${s || 0}"><v>${v}</v></c>`;
    return `<c r="${ref}" s="${s || 0}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`;
  };
  let r = 1;
  rows.push(`<row r="${r}">${cell(r, 0, pack.co + ' — ' + rep.title, 5)}</row>`); r++;
  rows.push(`<row r="${r}">${cell(r, 0, rep.sub || '', 6)}</row>`); r++;
  rows.push(`<row r="${r}">${cell(r, 0, 'Audit pack ' + pack.id + ' · generated ' + pack.stamp + ' by ' + pack.by, 6)}</row>`); r++;
  r++;
  const hr = r; rows.push(`<row r="${r}">${cols.map((c, i) => cell(r, i, c.h, 7)).join('')}</row>`); r++;
  for (const row of rep.rows) {
    const b = row._s === 'h' || row._s === 't';
    rows.push(`<row r="${r}">${cols.map((c, i) => {
      let v = row[c.k];
      if (c.d) { const x = xlDate(v); return x !== null ? cell(r, i, x, 4) : cell(r, i, v, b ? 1 : 0); }
      if (c.n) return v === '' || v === null || v === undefined ? cell(r, i, '', 0) : cell(r, i, r2(Number(v) || 0), b ? 3 : 2);
      return cell(r, i, v, b ? 1 : 0);
    }).join('')}</row>`); r++;
  }
  if (rep.tot && rep.rows.length) {
    rows.push(`<row r="${r}">${cols.map((c, i) => i === 0 ? cell(r, i, 'Total', 1) : rep.tot.includes(c.k) ? cell(r, i, r2(rep.rows.reduce((t, x) => t + (Number(x[c.k]) || 0), 0)), 3) : '').join('')}</row>`); r++;
  }
  for (const n of rep.notes || []) { r++; rows.push(`<row r="${r}">${cell(r, 0, n, 6)}</row>`); }
  const widths = cols.map(c => Math.min(60, Math.max(c.n ? 14 : c.d ? 12 : 10, String(c.h).length + 2, ...rep.rows.slice(0, 400).map(x => String(x[c.k] ?? '').length + 1))));
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews><sheetView workbookViewId="0"><pane ySplit="${hr}" topLeftCell="A${hr + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.join('')}</sheetData><pageSetup orientation="${rep.land ? 'landscape' : 'portrait'}" paperSize="9" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}
APB.xlsx = function (reps, pack) {
  const used = new Set(), names = reps.map(r => sheetName(r.sheet || r.title, used));
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="4"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font><font><b/><sz val="13"/><name val="Arial"/></font><font><sz val="9"/><color rgb="FF6B7280"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEDE9FE"/></patternFill></fill></fills><borders count="2"><border/><border><bottom style="thin"><color rgb="FF7C3AED"/></bottom></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="8"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="4" applyNumberFormat="1"/><xf numFmtId="4" fontId="1" applyNumberFormat="1" applyFont="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf fontId="2" applyFont="1"/><xf fontId="3" applyFont="1"/><xf fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1"/></cellXfs></styleSheet>`;
  const files = [
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${reps.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>` },
    { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>` },
    { name: 'docProps/core.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xmlEsc(pack.co)} audit pack</dc:title><dc:creator>OMNIME ACCOUNTING</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${pack.iso}</dcterms:created></cp:coreProperties>` },
    { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${xmlEsc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${reps.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${reps.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/styles.xml', data: styles },
    ...reps.map((r, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(r, pack) })),
  ];
  return APB.zip(files);
};

/* --- PDF (jsPDF + autoTable) --- */
// PDF standard fonts cover Latin-1 only: swap the few symbols they cannot draw. env.cjk (pdfcjk.js) brings a font for Chinese.
const pdfSym = v => String(v ?? '').replace(/✓/g, '(OK)').replace(/[·•]/g, '-').replace(/[–—]/g, '-').replace(/→/g, '>').replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
const pdfStd = v => pdfSym(v).replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '');
APB.pdf = function (rep, pack, env) {
  const d = new env.jsPDF({ unit: 'mm', format: 'a4', orientation: rep.land ? 'landscape' : 'portrait', compress: true });
  const pdfTxt = env.cjk ? pdfSym : pdfStd; if (env.cjk) env.cjk.wrap(d, env.cjkBad);
  const W = d.internal.pageSize.getWidth(), H = d.internal.pageSize.getHeight();
  // Same letterhead as the other documents: logo and company, a line in the logo's colour, then the report name.
  // Long names wrap in their own space and push the rest of the page down (TOP = where the table starts).
  const ink = [20, 21, 23], ac = env.accent || ink, F = (b, s, c) => { d.setFont('helvetica', b ? 'bold' : 'normal'); d.setFontSize(s); d.setTextColor(...c); };
  let lw = 0, lh = 0; if (env.cologo && /^data:image\/(png|jpe?g);base64,/.test(env.cologo)) { try { const p = d.getImageProperties(env.cologo); lh = 14; lw = lh * p.width / p.height; if (lw > 34) { lw = 34; lh = lw * p.height / p.width; } } catch (e) { lw = lh = 0; } }
  const x0 = 14 + (lw ? lw + 5 : 0), ids = [pack.reg ? 'Reg. No. ' + pack.reg : '', pack.tin ? 'TIN ' + pack.tin : ''].filter(Boolean).join('   -   ');
  F(1, 12.5, ink); const coL = d.splitTextToSize(pdfTxt(pack.co), W - 14 - x0); F(0, 8.5, ink); const idL = ids ? d.splitTextToSize(pdfTxt(ids), W - 14 - x0) : [];
  const th = coL.length * 5.2 + idL.length * 4, hb = Math.max(lh, th), LINE = 9 + hb + 3;
  F(1, 14, ink); const tiL = d.splitTextToSize(pdfTxt(rep.title), W - 28), tiW = d.getTextWidth(tiL[0]); F(0, 9, ink); const sub = pdfTxt(rep.sub || ''), side = tiL.length === 1 && tiW + 8 + d.getTextWidth(sub) <= W - 28, suL = sub && !side ? d.splitTextToSize(sub, W - 28) : [], TOP = LINE + 8 + (tiL.length - 1) * 6 + suL.length * 4.5 + 4;
  const head = () => {
    if (lw) try { d.addImage(env.cologo, /png/.test(env.cologo.slice(0, 15)) ? 'PNG' : 'JPEG', 14, 9 + (hb - lh) / 2, lw, lh); } catch (e) { }
    let y = 9 + (hb - th) / 2 + 4; F(1, 12.5, ink); coL.forEach((l, i) => d.text(l, x0, y + i * 5.2)); F(0, 8.5, [95, 99, 108]); idL.forEach((l, i) => d.text(l, x0, y + coL.length * 5.2 - 0.6 + i * 4));
    d.setDrawColor(...ac); d.setLineWidth(0.8); d.line(14, LINE, W - 14, LINE);
    y = LINE + 8; F(1, 14, ink); tiL.forEach((l, i) => d.text(l, 14, y + i * 6)); F(0, 9, [95, 99, 108]);
    if (side) { if (sub) d.text(sub, W - 14, y, { align: 'right' }); } else suL.forEach((l, i) => d.text(l, 14, y + (tiL.length - 1) * 6 + (i + 1) * 4.5));
    d.setTextColor(0);
  };
  const cols = rep.cols, num = cols.map(c => !!c.n);
  const body = rep.rows.map(r => cols.map(c => { const v = r[c.k]; return c.n ? (v === '' || v === null || v === undefined ? '' : fmN(v)) : c.d ? dmy(v) : pdfTxt(v); }));
  const style = rep.rows.map(r => r._s || '');
  const foot = rep.tot && rep.rows.length ? [cols.map((c, i) => i === 0 ? 'Total' : rep.tot.includes(c.k) ? fmN(rep.rows.reduce((t, x) => t + (Number(x[c.k]) || 0), 0)) : '')] : undefined;
  const colStyles = {}; cols.forEach((c, i) => { colStyles[i] = { halign: c.n ? 'right' : 'left' }; if (c.w) colStyles[i].cellWidth = c.w; });
  d.autoTable({
    startY: TOP, head: [cols.map(c => pdfTxt(c.h))], body: body.length ? body : [[{ content: rep.empty || 'Nothing recorded in this period.', colSpan: cols.length, styles: { halign: 'center', textColor: 120 } }]], foot,
    theme: 'grid', styles: { fontSize: rep.small ? 7 : 8, cellPadding: 1.5, lineColor: [215, 217, 222], overflow: 'linebreak' },
    headStyles: { fillColor: [20, 21, 23], textColor: 255, fontStyle: 'bold' }, footStyles: { fillColor: [236, 238, 242], textColor: 20, fontStyle: 'bold' },
    columnStyles: colStyles, margin: { left: 14, right: 14, top: TOP, bottom: 20 }, showFoot: 'lastPage',
    didParseCell: h => {
      if (h.section === 'head' || h.section === 'foot') { if (num[h.column.index]) h.cell.styles.halign = 'right'; return; }
      const s = style[h.row.index]; if (s === 'h') { h.cell.styles.fontStyle = 'bold'; h.cell.styles.fillColor = [244, 245, 246]; } if (s === 't') { h.cell.styles.fontStyle = 'bold'; h.cell.styles.fillColor = [236, 238, 242]; }
    },
    didDrawPage: head,
  });
  let y = d.lastAutoTable.finalY + 6;
  d.setFontSize(8); d.setTextColor(90);
  for (const n of rep.notes || []) { const ls = d.splitTextToSize(pdfTxt(n), W - 28); if (y + ls.length * 3.6 > H - 22) { d.addPage(); head(); y = TOP + 2; } d.text(ls, 14, y); y += ls.length * 3.6 + 1.5; }
  const n = d.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    d.setPage(i);
    if (env.logo) { try { d.saveGraphicsState(); d.setGState(new d.GState({ opacity: 0.06 })); const ww = rep.land ? 150 : 120, wh = ww * 213 / 434; d.addImage(env.logo, 'PNG', (W - ww) / 2, (H - wh) / 2, ww, wh); d.restoreGraphicsState(); } catch (e) { } }
    if (env.nobrand) continue;
    d.setDrawColor(220); d.setLineWidth(0.2); d.line(14, H - 14, W - 14, H - 14);
    d.setFont('helvetica', 'normal'); d.setFontSize(7.5); d.setTextColor(110);
    d.text(pdfTxt((pack.label || 'Audit pack ' + pack.id) + ' - generated ' + pack.stamp + ' by ' + pack.by + ' - ' + (env.brand || 'OMNIME ACCOUNTING')), 14, H - 9.5);
    d.text('Computer-generated report. No signature required.', 14, H - 6);
    d.text('Page ' + i + ' of ' + n, W - 14, H - 9.5, { align: 'right' }); d.setTextColor(0);
  }
  return new Uint8Array(d.output('arraybuffer'));
};

APB.sha256 = async function (u8) {
  const c = (typeof crypto !== 'undefined' && crypto.subtle) ? crypto : (typeof require === 'function' ? require('crypto').webcrypto : null);
  const h = await c.subtle.digest('SHA-256', u8); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
};

/* Build every file of the pack. pack = output of APC.collect(); env = {jsPDF, logo} */
APB.build = async function (pack, env, onStep) {
  const files = [], safe = s => String(s).replace(/[^\w\- .&()]+/g, ' ').replace(/\s+/g, ' ').trim();
  const reps = pack.reports;
  for (let i = 0; i < reps.length; i++) {
    const r = reps[i], base = String(i + 1).padStart(2, '0') + ' ' + safe(r.title);
    if (onStep) await onStep('PDF and Excel: ' + r.title, i, reps.length);
    files.push({ name: 'PDF/' + base + '.pdf', data: APB.pdf(r, pack, env) });
    files.push({ name: 'Excel/' + base + '.xlsx', data: APB.xlsx([r], pack) });
  }
  files.push({ name: 'Excel/00 All reports in one workbook.xlsx', data: APB.xlsx(reps, pack) });
  for (const d of pack.docs || []) files.push({ name: 'Supporting documents/' + d.name, data: d.data });
  const list = reps.map((r, i) => '  ' + String(i + 1).padStart(2, '0') + '  ' + r.title + (r.sub ? ' — ' + r.sub : '') + '  (' + r.rows.length + ' lines)').join('\r\n');
  files.unshift({ name: '00 README - start here.txt', data:
`${pack.co} — AUDIT PACK
Period: ${dmy(pack.from)} to ${dmy(pack.to)}
Pack ID: ${pack.id}
Generated: ${pack.stamp} by ${pack.by}
Software: OMNIME ACCOUNTING (https://omnime.com.my)

WHAT IS INSIDE
Every report below is included twice: as a PDF (to read and file) and as an Excel workbook (to filter, re-add and tick).
"Excel/00 All reports in one workbook.xlsx" has every report as a separate tab.

${list}

Supporting documents: ${pack.docs ? pack.docs.length : 0} file(s) in the "Supporting documents" folder (invoices, bills, receipts uploaded to the portal).
${pack.docsSkipped ? pack.docsSkipped + ' further document(s) were too large for one download; they are listed in the Source documents index and can be opened in the portal.\r\n' : ''}Records changed in this period are listed in the Audit trail (who, when, what).

HOW TO CHECK THIS PACK HAS NOT BEEN ALTERED
"00 MANIFEST - file fingerprints.csv" lists a SHA-256 fingerprint for every file. Any change to a file changes its fingerprint.
The portal also keeps a permanent log of this download (Pack ID, date, user and the manifest fingerprint).

RECORD KEEPING
Malaysian companies must keep accounting records for 7 years (Companies Act 2016 s.245; Income Tax Act 1967 s.82;
LHDN Public Ruling 4/2000: cash book, sales ledger, purchases ledger and general ledger, plus source documents).
Keep this pack together with the bank statements for the same period.

FIGURES
The trial balance, profit & loss and balance sheet are calculated by the portal from the transactions in the ledgers,
so every total can be traced to the lines in the other reports. Amounts are in Ringgit Malaysia (RM).
This pack contains personal data (staff and customer details). Share it only with your auditor or tax agent.
` });
  const man = [['File', 'Bytes', 'SHA-256']];
  for (const f of files) { const u = typeof f.data === 'string' ? enc(f.data) : f.data; man.push([f.name, u.length, await APB.sha256(u)]); }
  const manCsv = '\uFEFF' + man.map(r => r.map(v => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v).join(',')).join('\r\n');
  files.splice(1, 0, { name: '00 MANIFEST - file fingerprints.csv', data: manCsv });
  const manHash = await APB.sha256(enc(manCsv));
  return { files, manHash, zip: APB.zip(files.map(f => ({ name: f.name, data: f.data }))) };
};

root.APB = APB;
if (typeof module !== 'undefined') module.exports = { APB };
})(typeof window !== 'undefined' ? window : globalThis);
