#!/usr/bin/env node
/**
 * What each web sale actually earned, in the currency Paddle pays out in.
 *
 *   PADDLE_API_KEY=... node scripts/paddle-earnings.mjs
 *
 * Reads only. For every completed transaction: where the buyer was, what
 * they paid, how much of it was tax, Paddle's fee, and what was left for
 * us — first in the sale currency, then in the balance (payout) currency at
 * the rate Paddle used. Then every refund and chargeback, which take their
 * earnings back out (Paddle keeps its fee on a refunded sale). The bottom
 * line is the figure a payout should add up to.
 *
 * Exists because a payout of $491.10 for 11 sales at £49.99 needed
 * explaining, and the only honest answer is Paddle's own numbers per sale.
 */
const PADDLE_API = 'https://api.paddle.com';
const key = (process.env.PADDLE_API_KEY ?? '')
  .trim().replace(/^Bearer\s+/i, '').replace(/^["']|["']$/g, '').trim();

const line = (s = '') => console.log(s);
const head = (s) => { line(); line(`── ${s} ${'─'.repeat(Math.max(0, 58 - s.length))}`); };

if (!key.startsWith('pdl_')) {
  line(key ? `That doesn't look like a Paddle API key — it should start with "pdl_".`
           : 'usage: PADDLE_API_KEY=... node scripts/paddle-earnings.mjs');
  process.exit(1);
}

let failed = false;
async function paddle(path) {
  const res = await fetch(`${PADDLE_API}${path}`, { headers: { Authorization: `Bearer ${key}` } });
  if (!res.ok) {
    failed = true;
    line(`  Paddle said ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`);
    return null;
  }
  return res.json();
}
async function all(path) {
  const out = []; let after = null;
  for (;;) {
    const sep = path.includes('?') ? '&' : '?';
    const page = await paddle(`${path}${sep}per_page=30${after ? `&after=${encodeURIComponent(after)}` : ''}`);
    if (!page) break;
    const items = page.data ?? [];
    out.push(...items);
    if (!page.meta?.pagination?.has_more || items.length === 0) break;
    after = items[items.length - 1].id;
  }
  return out;
}

// Paddle amounts are strings in the currency's minor unit.
const m = (v) => (v === undefined || v === null || v === '' ? null : Number(v) / 100);
const f = (v, c = '') => (v === null ? '—' : `${v.toFixed(2)}${c ? ' ' + c : ''}`);
const day = (t) => (t.billed_at ?? t.created_at ?? '').slice(0, 10);

const txns = (await all('/transactions?status=completed&include=customer,address'))
  .sort((a, b) => day(a).localeCompare(day(b)));

head('Price setup');
const taxModes = new Set(txns.flatMap((t) => (t.items ?? []).map((i) => i.price?.tax_mode)).filter(Boolean));
line(`  tax_mode on the sold price(s): ${[...taxModes].join(', ') || 'unknown'}`);
line('  (external = tax added on top of £49.99; internal = tax inside it;');
line('   account_setting = whatever the account default is)');

head(`Sales (${txns.length})`);
const earned = {}; // payout currency → total
const add = (bag, cur, v) => { bag[cur] = (bag[cur] ?? 0) + (v ?? 0); };
for (const t of txns) {
  const tt = t.details?.totals ?? {}; const pt = t.details?.payout_totals ?? {};
  const cur = tt.currency_code ?? t.currency_code; const pc = pt.currency_code;
  const country = t.address?.country_code ?? '??';
  line(`  ${day(t)}  ${country}  ${t.customer?.email ?? t.customer_id}  ${t.id}`);
  line(`    paid ${f(m(tt.grand_total ?? tt.total), cur)}  = ${f(m(tt.subtotal))} + tax ${f(m(tt.tax))}` +
       `   fee ${f(m(tt.fee))}   earnings ${f(m(tt.earnings), cur)}`);
  if (pc) {
    line(`    in payout currency: earnings ${f(m(pt.earnings), pc)}` +
         (pt.exchange_rate ? `  (rate ${pt.exchange_rate})` : ''));
    add(earned, pc, m(pt.earnings));
  }
}

head('Refunds, credits and chargebacks');
const adj = await all('/adjustments');
const takenBack = {};
if (adj.length === 0) line(failed ? '  Could not read — see above.' : '  None.');
for (const a of adj) {
  const pt = a.payout_totals ?? {};
  line(`  ${(a.created_at ?? '').slice(0, 10)}  ${a.action}  ${a.status}  ${a.transaction_id}`);
  line(`    ${a.reason ?? ''}`.trimEnd());
  line(`    earnings taken back: ${f(m(pt.earnings), pt.currency_code ?? '')}` +
       (pt.chargeback_fee?.amount ? `   chargeback fee ${f(m(pt.chargeback_fee.amount))}` : ''));
  if (a.status === 'approved') add(takenBack, pt.currency_code ?? '?', (m(pt.earnings) ?? 0) + (m(pt.chargeback_fee?.amount) ?? 0));
}

head('Bottom line');
if (failed) { line('INCOMPLETE — a request failed above, so these are not totals.'); process.exitCode = 2; }
// One line per payout currency. The balance currency can change (USD → GBP
// on 1 Dec 2026), and adding dollars to pounds gives a number that is
// neither — the first version of this script did exactly that.
for (const cur of new Set([...Object.keys(earned), ...Object.keys(takenBack)])) {
  const e = earned[cur] ?? 0; const b = takenBack[cur] ?? 0;
  line(`  ${cur}: earned ${f(e)}  less adjustments ${f(b)}  = ${f(e - b, cur)}`);
}
line('  (Only sales Paddle counted in this payout\'s period belong in it — compare');
line('   the dates above with the payout\'s statement if the totals still differ.)');
