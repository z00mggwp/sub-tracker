import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, clean, daysBetween, nextCharge, toIcs, totals } from '../site/subs.js';

test('next charge date', () => {
  const cases = [
    ['2026-01-15', 'month', '2026-03-10', '2026-03-15'],
    ['2026-01-15', 'month', '2026-03-15', '2026-03-15'],
    ['2026-01-15', 'month', '2026-03-16', '2026-04-15'],
    ['2026-01-31', 'month', '2026-02-10', '2026-02-28'],
    ['2026-01-31', 'month', '2026-03-01', '2026-03-31'],
    ['2024-02-29', 'year', '2025-01-01', '2025-02-28'],
    ['2024-02-29', 'year', '2027-03-01', '2028-02-29'],
    ['2025-11-30', 'quarter', '2026-02-01', '2026-02-28'],
    ['2026-01-10', 'half', '2026-07-11', '2027-01-10'],
    ['2026-01-01', 'week', '2026-01-08', '2026-01-08'],
    ['2026-01-01', 'week', '2026-01-09', '2026-01-15'],
    ['2027-05-01', 'month', '2026-01-01', '2027-05-01'],
  ];
  for (const [first, cycle, today, want] of cases) assert.equal(nextCharge(first, cycle, today), want, `${first} ${cycle} ${today}`);
});

test('day arithmetic', () => {
  assert.equal(addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(daysBetween('2026-02-27', '2026-03-01'), 2);
});

test('totals stay separate per currency', () => {
  const t = totals([{ price: 10, cycle: 'month', currency: 'EUR' }, { price: 60, cycle: 'year', currency: 'EUR' }, { price: 100, cycle: 'quarter', currency: 'TRY' }]);
  assert.deepEqual(t, { EUR: 180, TRY: 400 });
});

test('paused subscriptions drop out of totals until resumed', () => {
  const music = { price: 10, cycle: 'month', currency: 'EUR', paused: false };
  const gym = { price: 60, cycle: 'year', currency: 'EUR', paused: true };
  const cloud = { price: 8, cycle: 'quarter', currency: 'USD', paused: true };
  assert.deepEqual(totals([music, gym, cloud]), { EUR: 120 });
  assert.deepEqual(totals([gym, cloud]), {});
  cloud.paused = false;
  assert.deepEqual(totals([music, gym, cloud]), { EUR: 120, USD: 32 });
});

test('old backups load as active and a JSON round trip preserves paused entries', () => {
  const legacy = { name: 'Books', price: 4, currency: 'EUR', cycle: 'month', first: '2026-01-31', remind: 5 };
  const active = clean(legacy);
  assert.equal(active.paused, false);
  const paused = { ...active, name: 'Games', paused: true };
  const restored = JSON.parse(JSON.stringify([active, paused])).map(clean);
  assert.deepEqual(restored, [active, paused]);
  assert.deepEqual(totals(restored), { EUR: 48 });
});

test('entries are checked', () => {
  const ok = { name: ' Music ', price: '9,99', currency: 'EUR', cycle: 'month', first: '2026-01-31' };
  assert.deepEqual(clean(ok), { name: 'Music', price: 9.99, currency: 'EUR', cycle: 'month', first: '2026-01-31', remind: 3, paused: false });
  assert.throws(() => clean({ ...ok, name: ' ' }), /name/);
  assert.throws(() => clean({ ...ok, price: 'free' }), /price/);
  assert.throws(() => clean({ ...ok, cycle: 'toString' }), /how often/);
  assert.throws(() => clean({ ...ok, first: '2026-02-30' }), /does not exist/);
});

test('calendar file', () => {
  const ics = toIcs([clean({ name: 'Gym, pool; sauna', price: 30, currency: 'EUR', cycle: 'month', first: '2026-01-31', remind: 5 }), clean({ name: 'ş'.repeat(60), price: 1, cycle: 'week', first: '2026-01-01' })], '2026-02-01', '20260201T000000Z');
  assert.match(ics, /DTSTART;VALUE=DATE:20260228\r\nRRULE:FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=28,29,30,31;BYSETPOS=-1\r\n/);
  assert.match(ics, /SUMMARY:Gym\\, pool\\; sauna charges 30 EUR/);
  assert.match(ics, /TRIGGER:-P5D/);
  for (const line of ics.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line);
  assert.ok(ics.replace(/\r\n /g, '').includes('ş'.repeat(60)));
});
