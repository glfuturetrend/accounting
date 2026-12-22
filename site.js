// OMNIME public website: menu, product tour, monthly / yearly prices, promo dates and the demo request form.
// Shared by the home page inside index.html and the pages made by tools/site_build.js. It stores nothing and sends nothing by itself.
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
