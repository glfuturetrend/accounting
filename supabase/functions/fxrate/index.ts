// OMNIME ACCOUNTING — Bank Negara Malaysia exchange rate for a date.
// The browser can't reach BNM directly (the site only talks to its own database), so the app asks this function.
// In: { cur: 'USD', date: 'YYYY-MM-DD' }. Out: { rate (RM for 1 unit, 12 noon middle rate), date (the trading day used) }.
// Looks back up to 7 days for weekends and holidays. Reads public data only; needs no keys.
const H = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Content-Type': 'application/json',
};
const out = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: H });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: H });
  try {
    const { cur, date } = await req.json();
    if (!/^[A-Z]{3}$/.test(String(cur || '')) || !/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return out({ error: 'Send cur (e.g. USD) and date (YYYY-MM-DD).' }, 400);
    for (let i = 0; i < 8; i++) {
      const d = new Date(date + 'T00:00:00Z');
      d.setUTCDate(d.getUTCDate() - i);
      const ds = d.toISOString().slice(0, 10);
      const r = await fetch(`https://api.bnm.gov.my/public/exchange-rate/${cur}/date/${ds}?session=1200&quote=rm`, { headers: { Accept: 'application/vnd.BNM.API.v1+json' } });
      if (!r.ok) continue;
      const j = await r.json().catch(() => null);
      const x = j && (Array.isArray(j.data) ? j.data.find((y: { currency_code?: string }) => y.currency_code === cur) : j.data);
      const m = x && x.rate && Number(x.rate.middle_rate);
      if (m) return out({ rate: +(m / (Number(x.unit) || 1)).toFixed(6), date: x.rate.date || ds });
    }
    return out({ error: 'No Bank Negara rate found for ' + cur + ' in the 7 days up to ' + date + '.' }, 404);
  } catch (e) {
    return out({ error: String((e as Error).message || e) }, 500);
  }
});
