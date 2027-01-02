// OMNIME public website: menu, product tour, monthly / yearly prices, promo dates and the demo request form.
// Shared by the home page inside index.html and the pages made by tools/site_build.js. It sends nothing by itself;
// it only remembers on the visitor's own device that the offers were shown today.
/* ---------- the offers we have now: one list for the website pop-up and for the portal (offerTry in index.html) ----------
   until: last day it is shown. who: which companies it is for inside the portal. To end an offer early, set until to a past date
   (the strips and notices on the pages have their own dates: data-promo-until in tools/site_build.js, PROMO_END in firm-pricing.html, FIRMWLTO in index.html). */
window.OMOFFER = (() => {
  'use strict';
  const LIST = [
    { id: 'web', who: 'enterprise', until: '2027-02-28', title: 'Free website design for Enterprise customers', text: 'If your business is an Enterprise (sole proprietorship) and you use OMNIME, we design your website free of charge.',
      btn: 'Ask on WhatsApp', href: 'https://wa.me/60103568678?text=' + encodeURIComponent('Hi OMNIME, my business is an Enterprise. I would like to know more about the free website design.') },
    { id: 'wl', who: 'firm', until: '2027-02-28', title: 'Free white-label setup for accounting firms', text: 'Put your own name and logo on the portal. The RM 8,000 one-time setup is free with a package of 151 companies and above. 5 firms only, first come, first served.',
      btn: 'See firm packages', href: 'firm-pricing.html' },
  ];
  const day = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const say = s => new Date(s + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const list = () => LIST.filter(o => day() <= o.until);
  // never: also offer "Don’t show again" (used in the portal); it gets the offers that were on show
  const show = (offers, never) => {
    if (!offers.length || document.querySelector('.o-pop') || typeof HTMLDialogElement === 'undefined') return false;
    const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
    const d = el('dialog', 'om o-pop'), box = el('div', 'o-popin'), one = offers.length === 1, same = offers.every(o => o.until === offers[0].until);
    const x = el('button', 'o-popx'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.innerHTML = '<svg class="o-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    const h = el('h2', '', one ? offers[0].title : 'Current offers'); h.id = 'opoph'; h.tabIndex = -1; h.autofocus = true; d.setAttribute('aria-labelledby', 'opoph');
    const top = el('div', 'o-poph'); top.append(h); if (same) top.append(el('p', '', 'Until ' + say(offers[0].until))); box.append(x, top);
    offers.forEach(o => {
      const r = el('div', 'o-popr'), t = el('div'), a = el('a', 'o-btn', o.btn); a.href = o.href; a.target = '_blank'; a.rel = 'noopener';
      if (!one) t.append(el('h3', '', o.title)); t.append(el('p', '', o.text)); if (!same) t.append(el('p', 'o-small', 'Until ' + say(o.until))); r.append(t, a); box.append(r);
    });
    const end = el('div', 'o-pope'), c = el('button', 'o-btn o-line', 'Close'); c.type = 'button'; c.addEventListener('click', () => d.close());
    if (never) { const n = el('button', 'o-popn', 'Don’t show again'); n.type = 'button'; n.addEventListener('click', () => { never(offers.map(o => o.id)); d.close(); }); end.append(n); }
    end.append(c); box.append(end); d.append(box);
    x.addEventListener('click', () => d.close());
    let out = false; // the press must start and end outside: marking text in the box does not close it
    d.addEventListener('pointerdown', e => { out = e.target === d; });
    d.addEventListener('click', e => { if (out && e.target === d) d.close(); });
    d.addEventListener('close', () => d.remove());
    document.body.append(d); d.showModal(); d.scrollTop = 0; return true;
  };
  return { list, show, day };
})();
(() => {
  'use strict';
  const root = document.querySelector('.om'); if (!root) return;
  const all = (s, r = root) => [...r.querySelectorAll(s)], one = (s, r = root) => r.querySelector(s);

  // phone menu
  const top = one('.o-top'), burger = one('.o-burger');
  const menu = open => { top.classList.toggle('open', open); burger.setAttribute('aria-expanded', open); };
  if (burger) {
    burger.addEventListener('click', () => menu(!top.classList.contains('open')));
    one('.o-drop').addEventListener('click', e => { if (e.target.closest('a,button')) menu(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && top.classList.contains('open')) { menu(false); burger.focus(); } });
  }

  // product tour
  all('.o-tour').forEach(t => {
    const tabs = all('[role=tab]', t), panes = all('.o-pane', t);
    const show = i => { tabs.forEach((b, n) => { b.setAttribute('aria-selected', n === i); b.tabIndex = n === i ? 0 : -1; }); panes.forEach((p, n) => p.toggleAttribute('data-off', n !== i)); };
    tabs.forEach((b, i) => {
      b.addEventListener('click', () => { show(i); const r = b.parentNode; if (r.scrollWidth > r.clientWidth) r.scrollTo({ left: b.offsetLeft - 24, behavior: 'smooth' }); });
      b.addEventListener('keydown', e => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const n = (i + d + tabs.length) % tabs.length; show(n); tabs[n].focus(); });
    });
    show(0);
  });

  // monthly / yearly prices
  all('[data-bill]').forEach(b => b.addEventListener('click', () => {
    const y = b.dataset.bill === 'y';
    all('[data-bill]').forEach(x => x.setAttribute('aria-pressed', (x.dataset.bill === 'y') === y));
    all('[data-m][data-y]').forEach(e => { e.textContent = y ? e.dataset.y : e.dataset.m; });
    all('a[data-plan]').forEach(a => { a.href = 'contact.html?plan=' + a.dataset.plan + (y ? '&pay=yearly' : ''); });
  }));

  // offers with an end date (index.html does the same for its own page)
  const d = new Date(), today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  all('[data-promo-until]').forEach(e => { if (today > e.dataset.promoUntil) { if (e.dataset.after) e.textContent = e.dataset.after; else e.remove(); } });
  all('[data-year]').forEach(e => { e.textContent = d.getFullYear(); });

  // the offers pop up once a day, a moment after the page opens. Not on the request form, and not once the log-in or the portal is open.
  const offers = OMOFFER.list();
  if (offers.length && !document.getElementById('askf')) {
    const K = 'om.offer', seenToday = () => { try { return localStorage.getItem(K) === OMOFFER.day(); } catch (e) { return true; } };
    if (location.pathname.includes('accounting-firms')) offers.sort((a, b) => (b.who === 'firm') - (a.who === 'firm'));
    const site = document.getElementById('site'), pop = () => {
      if (document.hidden) return document.addEventListener('visibilitychange', () => setTimeout(pop, 600), { once: true });
      if ((site && site.hidden) || (top && top.classList.contains('open')) || seenToday()) return;
      const now = offers.filter(o => OMOFFER.day() <= o.until); // the page may have been open since yesterday
      if (OMOFFER.show(now)) try { localStorage.setItem(K, OMOFFER.day()); } catch (e) { /* private window: shown again next time */ }
    };
    setTimeout(pop, 1600);
  }

  // things slide into place the first time they are reached
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
    const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('o-in'); seen.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    all('.o-feat .o-shot,.o-mods,.o-plan,.o-door,.o-field,.o-steps li').forEach(e => seen.observe(e));
  }

  // which part of the page is being read
  const jump = all('.o-jump a');
  if (jump.length && 'IntersectionObserver' in window) {
    const spy = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) jump.forEach(a => a.classList.toggle('on', a.hash === '#' + e.target.id)); }), { rootMargin: '-35% 0px -55% 0px' });
    jump.forEach(a => { const s = document.getElementById(a.hash.slice(1)); if (s) spy.observe(s); });
  }

  // demo / subscribe request: writes the message, the visitor sends it from their own WhatsApp or email
  const f = document.getElementById('askf');
  if (f) {
    const q = new URLSearchParams(location.search), el = f.elements, set = (k, v) => { if (v && [...el[k].options].some(o => o.value === v)) el[k].value = v; };
    if (q.get('plan')) { set('plan', q.get('plan')); set('want', q.get('plan') === 'firm' ? 'quote' : 'subscribe'); }
    set('want', q.get('want')); set('pay', q.get('pay'));
    const err = one('#askerr');
    const text = () => {
      const v = k => el[k].value.trim(), lbl = k => el[k].options[el[k].selectedIndex].text;
      const hello = { demo: 'I would like a demonstration of OMNIME.', subscribe: 'I would like to subscribe to OMNIME.', quote: 'I would like a quote for our accounting firm.', question: 'I have a question about OMNIME.' }[v('want')];
      const rows = ['Hi OMNIME, ' + hello, '', 'Name: ' + v('name'), 'Company: ' + v('company')];
      if (v('plan')) rows.push('Plan: ' + lbl('plan') + (v('plan') === 'firm' ? '' : ', ' + lbl('pay').toLowerCase()));
      if (v('note')) rows.push('', v('note'));
      return rows.join('\n');
    };
    const ready = () => { const bad = ['name', 'company'].find(k => !el[k].value.trim()); err.textContent = bad ? (bad === 'name' ? 'Please enter your name.' : 'Please enter your company name.') : ''; if (bad) el[bad].focus(); return !bad; };
    const go = u => { const a = document.createElement('a'); a.href = u; a.target = '_blank'; a.rel = 'noopener'; f.after(a); a.click(); a.remove(); };
    f.addEventListener('submit', e => { e.preventDefault(); if (ready()) go('https://wa.me/60103568678?text=' + encodeURIComponent(text())); });
    one('#askmail').addEventListener('click', () => { if (ready()) location.href = 'mailto:admin@omnime.com.my?subject=' + encodeURIComponent('OMNIME: ' + el.want.options[el.want.selectedIndex].text) + '&body=' + encodeURIComponent(text()); });
  }
})();
