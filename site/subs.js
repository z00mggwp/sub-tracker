// Subscription dates and totals. Dates are plain "YYYY-MM-DD" strings, so time zones never shift them.

export const CYCLES = { week: 'weekly', month: 'monthly', quarter: 'every 3 months', half: 'every 6 months', year: 'yearly' };
const MONTHS = { month: 1, quarter: 3, half: 6, year: 12 };
const PER_YEAR = { week: 365.25 / 7, month: 12, quarter: 4, half: 2, year: 1 };

const parse = (s) => {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s);
  if (!m) throw new Error('Choose a date');
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  if (mo < 1 || mo > 12 || d < 1 || d > daysIn(y, mo)) throw new Error('That date does not exist');
  return [y, mo, d];
};
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const iso = (y, m, d) => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const dayNumber = (s) => Date.UTC(...parse(s).map((n, i) => (i === 1 ? n - 1 : n))) / 864e5;

export const daysBetween = (a, b) => dayNumber(b) - dayNumber(a);
export function addDays(s, n) {
  const d = new Date((dayNumber(s) + n) * 864e5);
  return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** The first charge on or after `today`. A plan started on the 31st charges on the last day of short months. */
export function nextCharge(first, cycle, today) {
  if (!CYCLES[cycle]) throw new Error(`Unknown cycle "${cycle}"`);
  if (first >= today) return first;
  if (cycle === 'week') return addDays(today, (7 - (daysBetween(first, today) % 7)) % 7);
  const [y, m, d] = parse(first);
  const [ty, tm] = parse(today);
  const step = MONTHS[cycle];
  for (let k = Math.max(0, Math.floor(((ty - y) * 12 + tm - m) / step)); ; k++) {
    const index = m - 1 + k * step;
    const yy = y + Math.floor(index / 12);
    const mm = (index % 12) + 1;
    const date = iso(yy, mm, Math.min(d, daysIn(yy, mm)));
    if (date >= today) return date;
  }
}

export const yearly = (s) => s.price * PER_YEAR[s.cycle];

/** Yearly totals for active subscriptions, kept separate per currency. */
export function totals(subs) {
  const out = {};
  for (const s of subs) {
    if (s.paused) continue;
    out[s.currency] = (out[s.currency] || 0) + yearly(s);
  }
  return out;
}

/** Checks one entry and returns a clean copy, or throws a message for the person. */
export function clean(s) {
  const name = String(s.name ?? '').trim().slice(0, 80);
  if (!name) throw new Error('Give it a name');
  const price = typeof s.price === 'number' ? s.price : Number(String(s.price).trim().replace(',', '.'));
  if (!(price > 0 && price < 1e9)) throw new Error('The price must be more than zero');
  if (!Object.hasOwn(CYCLES, s.cycle)) throw new Error('Choose how often it is charged');
  parse(String(s.first));
  const remind = Number(s.remind ?? 3);
  return {
    name, price, currency: String(s.currency ?? '').trim().slice(0, 8), cycle: s.cycle, first: s.first,
    remind: Number.isInteger(remind) && remind >= 0 && remind <= 60 ? remind : 3,
    paused: s.paused === true,
  };
}

const icsText = (s) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
/** iCalendar lines may be at most 75 bytes; longer ones continue on the next line after a space. */
function fold(line) {
  const out = [];
  let cur = '';
  let size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (size + n > 74) {
      out.push(cur);
      cur = ' ';
      size = 1;
    }
    cur += ch;
    size += n;
  }
  return [...out, cur].join('\r\n');
}

/** A calendar file with one repeating event and one reminder per subscription. */
export function toIcs(subs, today, stamp) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//sub-tracker//EN'];
  subs.forEach((s, i) => {
    const start = nextCharge(s.first, s.cycle, today);
    const day = +s.first.slice(8);
    // "The 31st, or the last day of the month" has no simple rule, so list the days and take the last that exists.
    const tail = day > 28 ? `;BYMONTHDAY=${Array.from({ length: day - 27 }, (_, k) => 28 + k).join(',')};BYSETPOS=-1` : '';
    const rule = s.cycle === 'week' ? 'FREQ=WEEKLY' : `FREQ=MONTHLY;INTERVAL=${MONTHS[s.cycle]}${tail}`;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${stamp}-${i}@sub-tracker`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${start.replace(/-/g, '')}`,
      `RRULE:${rule}`,
      `SUMMARY:${icsText(`${s.name} charges ${s.price} ${s.currency}`.trim())}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${icsText(`${s.name} renews soon`)}`,
      `TRIGGER:-P${s.remind}D`,
      'END:VALARM',
      'END:VEVENT',
    );
  });
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}
