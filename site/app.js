import { CYCLES, clean, daysBetween, nextCharge, toIcs, totals, yearly } from './subs.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const KEY = 'sub-tracker';
const f = $('form').elements;
let subs = [];
let editing = -1;
try {
  subs = JSON.parse(localStorage.getItem(KEY) || '[]').map(clean);
} catch {}

const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
const money = (n, c) => `${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${c ? ` ${c}` : ''}`;
const when = (n) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);

f.cycle.append(...Object.entries(CYCLES).map(([value, textContent]) => el('option', { value, textContent, defaultSelected: value === 'month' })));

function button(text, label, onclick) {
  const b = el('button', { type: 'button', textContent: text, onclick });
  b.setAttribute('aria-label', label);
  return b;
}

function render() {
  try {
    localStorage.setItem(KEY, JSON.stringify(subs));
  } catch {}
  const t = Object.entries(totals(subs)).sort((a, b) => b[1] - a[1]);
  $('big').textContent = t.length ? t.map(([c, n]) => money(n, c)).join(' + ') : '0';
  $('month').textContent = t.length
    ? `a year, or ${t.map(([c, n]) => money(n / 12, c)).join(' + ')} a month`
    : subs.length ? 'a year. All subscriptions are paused.' : 'a year. Add your first subscription below.';
  const rows = subs.map((s, i) => ({ s, i, next: nextCharge(s.first, s.cycle, today) })).sort((a, b) => a.next.localeCompare(b.next));
  $('list').replaceChildren(
    ...rows.map(({ s, i, next }) => {
      const days = daysBetween(today, next);
      const action = s.paused ? 'Resume' : 'Pause';
      const row = el(
        'li',
        { className: !s.paused && days <= s.remind ? 'soon' : '' },
        el('div', {}, el('strong', { textContent: s.name }), el('span', { textContent: `${money(s.price, s.currency)} ${CYCLES[s.cycle]}${s.cycle === 'year' ? '' : `, ${money(yearly(s), s.currency)} a year`}` })),
        el('div', { className: 'when' }, el('b', { textContent: s.paused ? 'Paused' : when(days) }), el('span', { textContent: next })),
        button(action, `${action} ${s.name}`, () => {
          s.paused = !s.paused;
          render();
        }),
        button('Edit', `Edit ${s.name}`, () => edit(i)),
        button('Delete', `Delete ${s.name}`, () => {
          subs.splice(i, 1);
          stop();
          render();
        }),
      );
      return row;
    }),
  );
  $('tools').hidden = !subs.length;
}

function edit(i) {
  editing = i;
  for (const k of ['name', 'price', 'currency', 'cycle', 'first', 'remind']) f[k].value = subs[i][k];
  $('submit').textContent = 'Save changes';
  $('cancel').hidden = false;
  f.name.focus();
}
function stop() {
  editing = -1;
  const { value } = f.currency;
  $('form').reset();
  f.currency.value = value;
  f.first.value = today;
  $('submit').textContent = 'Add';
  $('cancel').hidden = true;
  $('error').textContent = '';
}
$('cancel').onclick = stop;
$('form').onsubmit = (e) => {
  e.preventDefault();
  try {
    const fields = Object.fromEntries(['name', 'price', 'currency', 'cycle', 'first', 'remind'].map((k) => [k, f[k].value]));
    const s = clean({ ...fields, paused: subs[editing]?.paused });
    if (editing >= 0) subs[editing] = s;
    else subs.push(s);
    stop();
    render();
  } catch (err) {
    $('error').textContent = err.message;
  }
};
function save(text, name, type) {
  const a = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$('ics').onclick = () => save(toIcs(subs, today, new Date().toISOString().replace(/[-:]|\.\d+/g, '')), 'subscriptions.ics', 'text/calendar');
$('json').onclick = () => save(JSON.stringify(subs, null, 2), 'subscriptions.json', 'application/json');
$('open').onchange = async (e) => {
  try {
    const list = JSON.parse(await e.target.files[0].text()).map(clean);
    if (!subs.length || confirm(`Replace your ${subs.length} subscriptions with the ${list.length} in this file?`)) subs = list;
    $('error').textContent = '';
    render();
  } catch {
    $('error').textContent = 'That file is not a sub-tracker backup.';
  }
  e.target.value = '';
};
stop();
render();
