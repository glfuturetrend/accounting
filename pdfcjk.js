/* Chinese in every PDF.
   The fonts built into a PDF know only Western letters: Chinese came out as wrong characters.
   This file gives the PDF maker (jsPDF) a Chinese font for the texts that need one, and only for those:
   a PDF without Chinese is made exactly as before and downloads nothing.

   Font files (made by tools/pdf_fonts.py from Noto Sans SC, see fonts/OFL.txt):
     n  cjk-regular  about 15,000 characters: Simplified, Traditional, Cantonese, names, Japanese kana
     b  cjk-bold     the same characters, bold
     x  cjk-rare     every character of the font; fetched only when a text has one the first two lack */
(function (root) {
  'use strict';
  const FILE = { n: 'fonts/cjk-regular.ttf?v=1', b: 'fonts/cjk-bold.ttf?v=1', x: 'fonts/cjk-rare.ttf?v=1' };
  const FAM = 'cjk-';                       // name of our fonts inside the PDF
  const C = { file: Object.assign({}, FILE), bin: {}, has: {} };
  const busy = {};

  // What the built-in fonts can print (Latin-1 and the Windows extras such as € and “ ”).
  const STD = /^[\x00-\x7E\xA0-\xFF\u20AC\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u017D\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u017E\u0178]*$/;
  const HAN = /[\u2E80-\u2FDF\u3005-\u3007\u3021-\u3029\u3040-\u30FF\u3105-\u312F\u31A0-\u31BF\u3400-\u9FFF\uF900-\uFAFF]/;
  // Letters worth fetching a font for. Others (Tamil, Arabic, Thai ...) are not in it.
  const HAVE = /[\u0100-\u024F\u0370-\u052F\u1E00-\u1EFF\u2010-\u27BF\u2B05-\u2B07\u2E80-\u33FF\u3400-\u9FFF\uF900-\uFAFF\uFE30-\uFE6F\uFF00-\uFFEF]/;
  // Signs that can be written with normal letters: no need to fetch a font only for these.
  const SIGN = { '\u2192': '>', '\u2190': '<', '\u21D2': '>', '\u2194': '<>', '\u2264': '<=', '\u2265': '>=', '\u2260': '<>', '\u2248': '~', '\u2713': 'OK', '\u2714': 'OK', '\u2715': 'x', '\u2716': 'x', '\u2717': 'x', '\u2718': 'x', '\u25CF': '\u2022', '\u25AA': '\u2022', '\u25A0': '\u2022', '\u2023': '\u2022', '\u2043': '-', '\u2015': '\u2014', '\u2032': "'", '\u2033': '"', '\u2044': '/', '\u2236': ':', '\u22C5': '\u00B7', '\u30FB': '\u00B7',
    '\u2705': 'OK', '\u2611': 'OK', '\u2610': '[ ]', '\u274C': 'x', '\u274E': 'x', '\u2612': 'x', '\u2757': '!', '\u2755': '!', '\u2753': '?', '\u2754': '?', '\u2795': '+', '\u2796': '-' };
  // Small pictures (phone emoji) in these ranges are left out, except the ones our font can draw.
  const PIC = /[\u231A\u231B\u23E9-\u23FF\u2600-\u27BF\u2B00-\u2BFF]/g, KEEP = /[\u2600-\u2603\u2605\u2606\u2609\u260E\u260F\u2616\u2617\u261C-\u261F\u262F\u2640-\u2642\u2660-\u266F\u2672-\u267D\u26A0\u26BD\u26BE\u2702\u271A\u273D\u273F\u2740\u2756\u2776-\u2793\u27A1\u2B05-\u2B07]/;
  const std = t => STD.test(t);

  // Same words, without what no font prints: emoji, invisible marks and special spaces. Signs are always written the same way,
  // in a line with Chinese or without, so a text is as wide when it is measured as when it is drawn.
  function tidy(t) {
    if (STD.test(t)) return t;
    return t.normalize('NFC')
      .replace(/[\t\u2000-\u200A\u202F\u205F\u3000]/g, ' ').replace(/[\u2010\u2011\u2212]/g, '-')
      .replace(/[\u0080-\u009F\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF\uFE00-\uFE0F\u20E3]/g, '')
      .replace(/[\u{1F000}-\u{1FAFF}\u{E0000}-\u{E01EF}]/gu, '')
      .replace(/(\d?)([\u2150-\u215E\u2189])/g, (m, a, f) => a + (a ? ' ' : '') + f.normalize('NFKD').replace('\u2044', '/'))   // 2\u215B inch: 2 1/8 inch
      .replace(/[\u00B2\u00B3\u00B9]*[\u2070\u2074-\u207B][\u00B2\u00B3\u00B9\u2070\u2074-\u207B]*/g, m => '^' + m.normalize('NFKD').replace('\u2212', '-'))                              // 10 to the power of 6: 10^6
      .replace(/[\u2015-\u2BFF\u30FB]/g, c => SIGN[c] || c).replace(PIC, c => KEEP.test(c) ? c : '');
  }
  const BAR = { '\u0141': 'L', '\u0142': 'l', '\u0110': 'D', '\u0111': 'd', '\u0126': 'H', '\u0127': 'h', '\u0131': 'i', '\u0166': 'T', '\u0167': 't' };
  const plain = c => { if (BAR[c]) return BAR[c]; const b = c.normalize('NFKD').replace(/[\u0300-\u036F]/g, ''); return b && STD.test(b) ? b : ''; };
  // Text for the built-in fonts: signs in letters, accents dropped, anything else a question mark.
  const toStd = t => Array.from(t).map(c => STD.test(c) ? c : SIGN[c] || plain(c) || '?').join('');

  // Chinese signs and their full-width marks; the rest of a line stays in the built-in font.
  const W = '\\u2E80-\\u33FF\\u3400-\\u9FFF\\uF900-\\uFAFF\\uFE30-\\uFE4F\\uFF00-\\uFFEF';
  const PIECE = new RegExp('[' + W + ']+|[^' + W + '\\s]+|\\s+', 'g'), ATOM = new RegExp('[' + W + ']|[^' + W + '\\s]+|\\s+', 'g');
  // Marks that may not begin a line, and marks that may not end one.
  const NOSTART = /^[\uFF0C\u3002\u3001\uFF1B\uFF1A\uFF01\uFF1F\uFF09\u3011\u300B\u300D\u300F\u3009\u3015\u3017\uFF05\u2026\u30FB\uFF5E\u2019\u201D,.;:!?)\]}%]/, NOEND = /[\uFF08\u3010\u300A\u300C\u300E\u3008\u3014\u3016\u2018\u201C(\[{]$/;

  // The real widths of the built-in fonts (1/1000 of the letter size), space to ~ and a few more. jsPDF's own table is a little too
  // small, so the Chinese after a long English text would be printed on top of the last letter.
  const TRUE = { n: [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584],
    b: [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584] };
  const MORE = { "€":[556],"‚":[222,278],"ƒ":[556],"„":[333,500],"…":[1000],"†":[556],"‡":[556],"‰":[1000],"Š":[667],"‹":[333],"Œ":[1000],"Ž":[611],"‘":[222,278],"’":[222,278],"“":[333,500],"”":[333,500],"•":[350],"–":[556],"—":[1000],"™":[1000],"š":[500,556],"›":[333],"œ":[944],"ž":[500],"Ÿ":[500,556],"\u00a0":[278],"¡":[333],"¢":[556],"£":[556],"¤":[556],"¥":[556],"¦":[260,280],"§":[556],"¨":[333],"©":[737],"ª":[370],"«":[556],"¬":[584],"\u00ad":[333],"®":[737],"¯":[333],"°":[400],"±":[584],"²":[333],"³":[333],"´":[333],"µ":[556,611],"¶":[537,556],"·":[278],"¸":[333],"¹":[333],"º":[365],"»":[556],"¼":[834],"½":[834],"¾":[834],"¿":[611],"À":[667,722],"Á":[667,722],"Â":[667,722],"Ã":[667,722],"Ä":[667,722],"Å":[667,722],"Æ":[1000],"Ç":[722],"È":[667],"É":[667],"Ê":[667],"Ë":[667],"Ì":[278],"Í":[278],"Î":[278],"Ï":[278],"Ð":[722],"Ñ":[722],"Ò":[778],"Ó":[778],"Ô":[778],"Õ":[778],"Ö":[778],"×":[584],"Ø":[778],"Ù":[722],"Ú":[722],"Û":[722],"Ü":[722],"Ý":[667],"Þ":[667],"ß":[611],"à":[556],"á":[556],"â":[556],"ã":[556],"ä":[556],"å":[556],"æ":[889],"ç":[500,556],"è":[556],"é":[556],"ê":[556],"ë":[556],"ì":[278],"í":[278],"î":[278],"ï":[278],"ð":[556,611],"ñ":[556,611],"ò":[556,611],"ó":[556,611],"ô":[556,611],"õ":[556,611],"ö":[556,611],"÷":[584],"ø":[611],"ù":[556,611],"ú":[556,611],"û":[556,611],"ü":[556,611],"ý":[500,556],"þ":[556,611],"ÿ":[500,556] };

  function need(st, k) { if (!st.failed.has(k)) st.need.add(k); }
  // The font for one piece; null = none of ours (yet). Notes in st.need what must be fetched first.
  function face(st, t, bold) {
    if (!HAVE.test(t)) return null;
    let k = bold ? 'b' : 'n';
    if (!C.bin[k]) { need(st, k); const o = bold ? 'n' : 'b'; if (st.failed.has(k) && C.bin[o]) k = o; else return null; }
    if (HAN.test(t) && Array.from(t).some(c => HAN.test(c) && !C.has[k][c.charCodeAt(0)])) { if (C.bin.x) return 'x'; need(st, 'x'); }
    return k;
  }
  // The text in font k. A letter that font k lacks would cut off the rest of the line, so it is replaced.
  function fit(t, k) {
    const has = C.has[k];
    return Array.from(t).map(c => c.length === 1 && has[c.charCodeAt(0)] ? c : c < ' ' ? ' ' : plain(c) || (has[0x25A1] ? '\u25A1' : '?')).join('');
  }
  // One line cut into parts, each with its font: [{t, k}], k null = the built-in font.
  function parts(st, text, bold) {
    const t = tidy(text); if (STD.test(t)) return [{ t, k: null }];
    if (!Array.from(t).some(c => !STD.test(c) && !SIGN[c] && HAVE.test(c))) return [{ t: toStd(t), k: null }];
    const out = [];
    (t.match(PIECE) || []).forEach(z => {
      const k = STD.test(z) ? null : face(st, z, bold), v = STD.test(z) ? z : k ? fit(z, k) : toStd(z), l = out[out.length - 1];
      if (l && l.k === k) l.t += v; else out.push({ t: v, k });
    });
    return out;
  }
  // Where a line may be cut: after any Chinese sign, but only between English words.
  function atoms(t) {
    const out = [];
    (t.match(ATOM) || []).forEach(z => { const l = out[out.length - 1]; if (l && !/^\s/.test(z) && !/\s$/.test(l) && (NOSTART.test(z) || NOEND.test(l))) out[out.length - 1] += z; else out.push(z); });
    return out;
  }

  // Let one PDF document print Chinese. Everything it draws, measures or splits goes through here.
  C.wrap = function (d, failed) {
    if (d.__cjk) return d;
    const st = d.__cjk = { need: new Set(), failed: failed || new Set(), reg: {} }, seen = new Map();
    const o = { text: d.text, split: d.splitTextToSize, unit: d.getStringUnitWidth, table: d.autoTable };
    const ours = s => typeof s === 'string' && !STD.test(s), sf = d.internal.scaleFactor;
    const bold = () => /bold/i.test(d.getFont().fontStyle || '');
    const within = (k, fn) => {
      if (!k) return fn();
      if (!st.reg[k]) { const n = FAM + k + '.ttf'; d.addFileToVFS(n, C.bin[k]); d.addFont(n, FAM + k, 'normal'); st.reg[k] = 1; }
      const f = d.getFont(); d.setFont(FAM + k, 'normal');
      try { return fn(); } finally { d.setFont(f.fontName, f.fontStyle); }
    };
    const real = t => {
      if (!/^helvetica$/i.test(d.getFont().fontName)) return o.unit.call(d, t, { doKerning: false });
      const b = bold() ? 1 : 0, T = b ? TRUE.b : TRUE.n; let w = 0;
      for (const c of t) { const i = c.charCodeAt(0) - 32, m = MORE[c]; w += T[i] !== undefined ? T[i] / 1000 : m ? (m[b] || m[0]) / 1000 : o.unit.call(d, c, { doKerning: false }); }
      return w;
    };
    const w1 = p => p.k ? within(p.k, () => o.unit.call(d, p.t, { doKerning: false })) : real(p.t);
    const unit = t => {
      const f = d.getFont(), key = f.fontName + '|' + f.fontStyle + '|' + t; let w = seen.get(key);
      if (w === undefined) { w = parts(st, t, bold()).reduce((a, p) => a + w1(p), 0); seen.set(key, w); }
      return w;
    };
    const lines = (text, max) => {
      const t = tidy(text), out = []; if (unit(t) <= max) return [t];
      let cur = '', w = 0, sp = '';
      atoms(t).forEach(a => {
        if (/^\s/.test(a)) { sp += a; return; }
        const aw = unit(a); let sw = sp ? unit(sp) : 0;
        if (cur && w + sw + aw > max) { out.push(cur); cur = ''; w = 0; }
        if (!cur && out.length) { sp = ''; sw = 0; }
        if (!cur && sw + aw > max) { Array.from(a).forEach(c => {
          if (cur && w + unit(c) > max) { let q = cur, z = ''; while (NOSTART.test(z || c) && Array.from(q).length > 1) { const l = Array.from(q).pop(); q = q.slice(0, -l.length); z = l + z; } out.push(q); cur = z; w = z ? unit(z) : 0; }
          cur += c; w += unit(c); }); sp = ''; return; }
        cur += sp + a; w += sw + aw; sp = '';
      });
      if (cur || !out.length) out.push(cur);
      return out;
    };
    d.getStringUnitWidth = (t, p) => ours(t) ? unit(t) : o.unit.call(d, t, p);   // getTextWidth uses this too
    d.splitTextToSize = (t, w, p) => {
      const L = Array.isArray(t) ? t : String(t).split(/\r?\n/); if (!L.some(ours)) return o.split.call(d, t, w, p);
      const max = w * sf / ((p && p.fontSize) || d.getFontSize());
      return [].concat.apply([], L.map(s => ours(s) ? [].concat.apply([], s.split(/\r?\n/).map(q => lines(q, max))) : o.split.call(d, s, w, p)));
    };
    d.text = function (t, x, y, opt) {
      const many = Array.isArray(t); if (!(many ? t : [t]).some(ours)) return o.text.apply(d, arguments);
      const op = Object.assign({}, opt && typeof opt === 'object' ? opt : {}), al = op.align, mw = op.maxWidth; delete op.align; delete op.maxWidth;
      let L = [].concat.apply([], (many ? t : [t]).map(s => String(s).split(/\r\n|\r|\n/))); if (mw) L = [].concat.apply([], L.map(s => d.splitTextToSize(s, mw)));
      const fs = d.getFontSize() / sf, a = (Number(op.angle) || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), lh = fs * (op.lineHeightFactor || d.getLineHeightFactor());
      L.forEach((q, i) => {
        const P = parts(st, q, bold()), ws = P.map(p => w1(p) * fs), all = ws.reduce((m, n) => m + n, 0); let at = al === 'right' ? -all : al === 'center' ? -all / 2 : 0;
        P.forEach((p, j) => { if (p.t) within(p.k, () => o.text.call(d, p.t, x + at * c + i * lh * s, y - at * s + i * lh * c, op)); at += ws[j]; });
      });
      return d;
    };
    // Chinese has no spaces, so a table takes a whole sentence for one long word and squeezes the other columns.
    // Tell it how narrow such a text may really get: its longest English word, or a few Chinese signs.
    if (o.table) d.autoTable = function () {
      const a = Array.prototype.slice.call(arguments), p = a[a.length - 1];
      if (p && typeof p === 'object') {
        const h = p.didParseCell;
        a[a.length - 1] = Object.assign({}, p, { didParseCell: c => {
          const r = h ? h(c) : undefined, s = tidy([].concat(c.cell.text || []).join(' '));
          if (HAN.test(s)) { let v = 0; Object.defineProperty(c.cell, 'minReadableWidth', { configurable: true, enumerable: true, get: () => v, set: x => { v = Math.min(x, Math.max.apply(null, small(s).map(z => d.getTextWidth(z)).concat(0)) + c.cell.padding('horizontal') + 0.2); } }); }
          return r;
        } });
      }
      return o.table.apply(d, a);
    };
    return d;
  };
  const SMALL = new RegExp('[' + W + ']{1,5}|[^' + W + '\\s]+', 'g'), small = s => s.match(SMALL) || [];
  // Note a text that will be drawn later (footer, name of an attachment), so its font is fetched in time.
  C.probe = (d, t, bold) => { if (d.__cjk && t && parts(d.__cjk, String(t), !!bold).some(p => p.k)) d.__cjk.later = true; };
  C.std = std; C.tidy = tidy; C.toStd = toStd; C.atoms = atoms;

  // Characters of a font file: its cmap table (format 4), as {code: 1}.
  function chars(u8) {
    const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), n = v.getUint16(4), has = {};
    for (let i = 0; i < n; i++) {
      const p = 12 + i * 16; if (String.fromCharCode(u8[p], u8[p + 1], u8[p + 2], u8[p + 3]) !== 'cmap') continue;
      const at = v.getUint32(p + 8), m = v.getUint16(at + 2);
      for (let j = 0; j < m; j++) {
        const s = at + v.getUint32(at + 4 + j * 8 + 4); if (v.getUint16(s) !== 4) continue;
        const g = v.getUint16(s + 6) / 2, E = s + 14, S = E + g * 2 + 2, D = S + g * 2, R = D + g * 2;
        for (let q = 0; q < g; q++) {
          const a = v.getUint16(S + q * 2), z = v.getUint16(E + q * 2), dl = v.getUint16(D + q * 2), ro = v.getUint16(R + q * 2);
          for (let c = a; c <= z && c !== 0xFFFF; c++) { let id; if (!ro) id = (c + dl) & 0xFFFF; else { id = v.getUint16(R + q * 2 + ro + (c - a) * 2); if (id) id = (id + dl) & 0xFFFF; } if (id) has[c] = 1; }
        }
        return has;
      }
    }
    return has;
  }
  // Take a font file into memory (bytes of the file).
  C.add = function (k, buf) {
    const u = new Uint8Array(buf);
    if (u.length < 1000 || u[0] !== 0 || u[1] !== 1 || u[2] !== 0 || u[3] !== 0) throw new Error('not a font file');
    const has = chars(u); if (!has[0x4E2D]) throw new Error('not a Chinese font');
    let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
    C.has[k] = has; C.bin[k] = s;
  };
  // One file. It is given up when nothing has arrived for half a minute, not after a fixed time: a slow phone line may take minutes.
  C.get = async function (url, on) {   // tests replace this
    const ab = typeof AbortController === 'function' ? new AbortController() : null; let t = 0;
    const alive = () => { clearTimeout(t); if (ab) t = setTimeout(() => ab.abort(), 30000); };
    try {
      alive(); const r = await fetch(url, Object.assign({ cache: 'force-cache' }, ab ? { signal: ab.signal } : {})); if (!r.ok) throw new Error('HTTP ' + r.status);
      if (!r.body || !r.body.getReader) { clearTimeout(t); return await r.arrayBuffer(); }
      const rd = r.body.getReader(), L = []; let n = 0;
      for (;;) { alive(); const x = await rd.read(); if (x.done) break; L.push(x.value); n += x.value.length; if (on) on(n); }
      const u = new Uint8Array(n); let at = 0; L.forEach(x => { u.set(x, at); at += x.length; }); return u.buffer;
    } finally { clearTimeout(t); }
  };
  const MB = { n: 4.58, b: 4.57, x: 10.1 }, got = {};   // size of each file, and how much of it is here
  // Fetch fonts. Gives back the ones that could not be fetched.
  C.load = async function (ks) {
    const bad = [];
    await Promise.all(Array.from(ks).map(k => C.bin[k] ? null : (busy[k] = busy[k] || C.get(C.file[k], n => { got[k] = n; }).then(b => C.add(k, b)).finally(() => { delete busy[k]; delete got[k]; })).catch(() => { bad.push(k); })));
    return bad;
  };
  /* The same, with the user watching. ui.open() shows a box and gives back a promise that is kept when the user presses Cancel;
     ui.now(have, all) tells how many MB have arrived; ui.ask() asks what to do when it failed: 'again', 'plain' (print ? instead) or 'stop'; ui.close().
     Gives back the fonts that stay missing, or null when the user stopped. */
  async function fetchFor(ks, ui) {
    let miss = Array.from(ks); if (!ui) return C.load(miss);
    const stop = ui.open().then(() => null), all = miss.reduce((a, k) => a + MB[k], 0), show = () => ui.now(miss.reduce((a, k) => a + (C.bin[k] ? MB[k] : (got[k] || 0) / 1e6), 0), all), t = setInterval(show, 400);
    try {
      for (;;) {
        const r = await Promise.race([C.load(miss), stop]); if (!r || !r.length) return r;
        const a = await ui.ask(); if (a === 'plain') return r; if (a !== 'again') return null;
      }
    } finally { clearInterval(t); ui.close(); }
  }
  /* Make a PDF: draw(failed, small) gives back a finished document made with C.wrap(d, failed).
     When it turns out that a font is missing, fetch it and draw again. A PDF that holds a font is drawn
     with small = true, so the maker can pack it (a font inside makes the file about 300 KB bigger).
     ui: see fetchFor. ok() may stop it after a wait. Stopped: gives back null. */
  C.make = async function (draw, ui, ok) {
    const failed = new Set(); let d = null, small = false;
    for (let i = 0; i < 7; i++) {
      d = draw(failed, small);
      const miss = d && d.__cjk ? Array.from(d.__cjk.need).filter(k => !C.bin[k] && !failed.has(k)) : [];
      if (!miss.length) { if (small || !d || !d.__cjk || !(d.__cjk.later || Object.keys(d.__cjk.reg).length)) break; small = true; continue; }
      small = true; const bad = await fetchFor(miss, ui); if (!bad || ok && !ok()) return null;
      bad.forEach(k => failed.add(k));
    }
    if (d) d.__failed = failed;
    return d;
  };
  // For reports that are drawn in one go: fetch what these words need before drawing. Gives back the fonts that are missing (for C.wrap), or null when stopped.
  C.prep = async function (words, ui) {
    const st = { need: new Set(), failed: new Set() }, t = Array.from(new Set(tidy((String(words || '').normalize('NFC').match(/[^\x00-\xFF]+/g) || []).join('')))).join('');
    for (let i = 0; i < 3; i++) {
      st.need.clear(); parts(st, t, false); parts(st, t, true);
      const miss = Array.from(st.need).filter(k => !C.bin[k] && !st.failed.has(k)); if (!miss.length) break;
      const bad = await fetchFor(miss, ui); if (!bad) return null; bad.forEach(k => st.failed.add(k));
    }
    return st.failed;
  };
  root.PDFCJK = C;
  if (typeof module === 'object' && module.exports) module.exports = C;
})(typeof window !== 'undefined' ? window : globalThis);
