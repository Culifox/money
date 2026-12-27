/* Деньги — самостоятельное приложение для личных финансов.
   Перенесено из планировщика (fin.js) и оформлено в редакционном стиле Lingo. */

const KEY = 'money-app-state-v1';
const MONTHS_NOM = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
const MONTHS_GEN = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
const PALETTE = ['#c9d89c', '#d6cceb', '#c9d9e3', '#36363d', '#d8d5ca', '#b8cfc5', '#cbc4da', '#b7c9d6', '#dde3c9', '#e3e1da'];
const CAT_EMOJI = ['🍎', '💅', '📱', '🏠', '👗', '📚', '🚕', '🎁', '💊', '🎉', '🐾', '✈️', '☕', '🧾', '💻', '🏷️'];
const CAT_NONE = { id: 'none', name: 'Без категории', emoji: '❔', color: '#d8d8d3' };

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const parseNum = s => parseFloat(String(s == null ? '' : s).replace(/\s+/g, '').replace(',', '.'));
const numOrNull = s => { const n = parseNum(s); return isNaN(n) ? null : n; };
const pos = s => parseNum(s) > 0;
const optNum = s => s === '' || parseNum(s) >= 0;
const money = n => Math.round(Number(n) || 0).toLocaleString('ru-RU');
const usd = n => money(n) + '\u00A0$';
const byn = n => money(n) + '\u00A0BYN';
const total = (arr, f) => (arr || []).reduce((s, x) => s + (Number(f(x)) || 0), 0);
const plural = (n, a, b, c) => {
  n = Math.abs(n) % 100;
  const m = n % 10;
  if (n > 10 && n < 20) return c;
  if (m > 1 && m < 5) return b;
  return m === 1 ? a : c;
};
const years = n => {
  const y = Math.floor(n / 12), m = n % 12;
  return (y ? y + '\u00A0' + plural(y, 'год', 'года', 'лет') + ' ' : '') + (m || !y ? m + '\u00A0мес.' : '').trim();
};
const keyOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const nowMonth = () => keyOf(new Date()).slice(0, 7);
const mShift = (k, n) => {
  const d = new Date(+k.slice(0, 4), +k.slice(5) - 1 + n, 1);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
};
const mName = k => MONTHS_NOM[+k.slice(5) - 1] + ' ' + k.slice(0, 4);
const mNameGen = k => MONTHS_GEN[+k.slice(5) - 1] + ' ' + k.slice(0, 4);
const mDiff = (a, b) => (b.slice(0, 4) - a.slice(0, 4)) * 12 + (b.slice(5) - a.slice(5));
const nearDate = k => {
  const today = keyOf(new Date());
  if (k === today) return 'сегодня';
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (k === keyOf(y)) return 'вчера';
  return +k.slice(8) + '\u00A0' + MONTHS_GEN[+k.slice(5) - 1];
};
const buzz = kind => {
  if (navigator.vibrate) navigator.vibrate(kind === 'medium' ? 16 : 8);
};

let toastTimer = null;
function toast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
}

function ask(text, cb) {
  cb(confirm(text));
}

/* ---------- Состояние и миграции ---------- */
const defaultCats = () => [
  ['subs', 'Подписки', '📱'],
  ['food', 'Еда', '🍎'],
  ['beauty', 'Красота', '💅'],
  ['home', 'Дом', '🏠'],
  ['clothes', 'Одежда', '👗'],
  ['study', 'Обучение', '📚']
].map((c, i) => ({ id: c[0], name: c[1], emoji: c[2], color: PALETTE[i % PALETTE.length] }));

const INVEST_GROUPS = [
  { id: 'funds', name: 'Фонды', emo: '📊', color: '#d6cceb' },
  { id: 'crypto', name: 'Криптовалюта', emo: '🪙', color: '#c9d89c' },
  { id: 'stocks', name: 'Акции и другое', emo: '📈', color: '#c9d9e3' }
];

function finEmpty() {
  return {
    months: {},
    goal: null,
    expected: [],
    accounts: [],
    invest: [],
    wealth: { step: 5, cur: '$', done: [] },
    fixed: [],
    subs: [],
    cats: defaultCats(),
    rate: 3,
    loan: { balance: 0, rate1: 1, rate2: 15.4, graceEnd: '', deferEnd: '', pay1: 0, pay2: 0, endMonth: '', payments: [], extras: [] }
  };
}

function buildFromSeed(seed) {
  const f = finEmpty();
  Object.keys(seed.months || {}).forEach(k => {
    const s = seed.months[k];
    f.months[k] = {
      items: (s.items || []).map(i => ({ id: newId(), name: i[0], amount: i[1], gift: i[2] === 'gift', tax: 0 })),
      goal: s.goal || null,
      taxFlat: s.taxFlat || null,
      saveMe: s.saveMe == null && s.saveLesha == null ? null : (s.saveMe || 0) + (s.saveLesha || 0),
      plan: s.plan || null,
      costs: []
    };
  });
  f.goal = seed.goal ? Object.assign({}, seed.goal) : null;
  f.expected = (seed.expected || []).map(x => ({ id: newId(), name: x[0], amount: x[1] }));
  f.accounts = (seed.accounts || []).map(x => ({ id: newId(), name: x[0], amount: x[1] }));
  f.fixed = (seed.fixed || []).map(x => ({ id: newId(), name: x[0], amount: x[1], cat: x[2] || null }));
  f.subs = (seed.subs || []).map(x => ({ id: newId(), name: x[0], month: x[1], year: x[2], note: x[3] || '' }));
  if (seed.rate) f.rate = seed.rate;
  Object.assign(f.loan, seed.loan || {});
  return f;
}

function finMigrate() {
  if (!state || typeof state !== 'object') state = finEmpty();
  if (!state.months) state.months = {};
  if (!Array.isArray(state.expected)) state.expected = [];
  if (!Array.isArray(state.accounts)) state.accounts = [];
  if (!Array.isArray(state.invest)) state.invest = [];
  if (!state.wealth || typeof state.wealth !== 'object') state.wealth = { step: 5, cur: '$', done: [] };
  if (!Array.isArray(state.wealth.done)) state.wealth.done = [];
  if (!state.wealth.step || state.wealth.step <= 0) state.wealth.step = 5;
  if (!state.wealth.cur) state.wealth.cur = '$';
  if (!Array.isArray(state.fixed)) state.fixed = [];
  if (!Array.isArray(state.subs)) state.subs = [];
  if (!Array.isArray(state.cats) || !state.cats.length) state.cats = defaultCats();
  // Автоматически перекрашиваем старые персиковые/оранжевые цвета категорий в новую спокойную палитру
  const legacyColors = { '#f2c9bc': '#d6cceb', '#e7c2b0': '#c9d9e3', '#eccab5': '#d8d5ca', '#bbd2e0': '#c9d89c', '#3e3249': '#36363d' };
  state.cats.forEach((c, i) => {
    if (legacyColors[c.color]) c.color = legacyColors[c.color];
  });
  if (!state.rate || state.rate <= 0) state.rate = 3;
  if (!state.loan) state.loan = finEmpty().loan;
  if (!Array.isArray(state.loan.payments)) state.loan.payments = [];
  if (!Array.isArray(state.loan.extras)) state.loan.extras = [];
  Object.values(state.months).forEach(m => {
    if (!Array.isArray(m.items)) m.items = [];
    if (!Array.isArray(m.costs)) m.costs = [];
    if (m.saveLesha != null) {
      m.saveMe = (m.saveMe || 0) + m.saveLesha;
      delete m.saveLesha;
    }
  });
}

let state = finEmpty();
let activeTab = 'income';
let saveSub = 'savings';
let finMonth = nowMonth();
let chartYear = new Date().getFullYear();
let formCfg = null;
let formState = {};

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      state = JSON.parse(raw);
      finMigrate();
      return;
    }
  } catch (e) {}
  // Первый запуск — автоматически загружаем данные из таблицы
  if (window.FIN_SEED) {
    state = buildFromSeed(window.FIN_SEED);
    saveLocalOnly();
  } else {
    state = finEmpty();
  }
}

function saveLocalOnly() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
}

function save() {
  saveLocalOnly();
  if (typeof cloudTouch === 'function') cloudTouch();
  if (typeof syncTouch === 'function') syncTouch();
}

const catOf = id => state.cats.find(c => c.id === id) || CAT_NONE;
const monGet = k => state.months[k] || { items: [], costs: [] };
const monMake = k => state.months[k] || (state.months[k] = { items: [], costs: [] });
const activeIn = (x, k) => (!x.from || x.from <= k) && (!x.to || k <= x.to);

function stopItem(list, it) {
  it.to = mShift(nowMonth(), -1);
  if (it.from && it.to < it.from) list.splice(list.indexOf(it), 1);
}

function monCalc(k) {
  const m = monGet(k);
  const work = (m.items || []).filter(i => !i.gift);
  const gross = total(work, i => i.amount);
  const tax = total(work, i => i.amount * (i.tax || 0) / 100) + (m.taxFlat || 0);
  return {
    gross,
    tax,
    net: gross - tax,
    gifts: total((m.items || []).filter(i => i.gift), i => i.amount)
  };
}

function monSpent(k) {
  const m = monGet(k);
  const fixed = state.fixed.filter(x => activeIn(x, k));
  const subs = state.subs.filter(x => activeIn(x, k));
  return total(fixed, x => x.amount) + total(subs, s => s.month) * state.rate + total(m.costs || [], x => x.amount);
}

/* ---------- Строительные блоки UI ---------- */
function heroCard(o) {
  const toneCls = o.tone ? ' tone-' + o.tone : '';
  const hasRing = o.pct != null;
  const R = 38, C = 2 * Math.PI * R;
  const clamped = hasRing ? Math.max(0, Math.min(100, o.pct)) : 0;
  const dash = (clamped / 100) * C;
  const ringStroke = o.tone ? '#18181b' : (o.ringColor || '#c9d89c');
  const trackStroke = o.tone ? 'rgba(24,24,27,0.12)' : 'rgba(255,255,255,0.14)';

  const ringHtml = hasRing ? `
    <div class="ring-wrap">
      <svg viewBox="0 0 96 96" aria-hidden="true">
        <circle cx="48" cy="48" r="${R}" fill="none" stroke="${trackStroke}" stroke-width="9"/>
        <circle cx="48" cy="48" r="${R}" fill="none" stroke="${ringStroke}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${dash.toFixed(2)} ${(C - dash).toFixed(2)}"/>
      </svg>
      <div class="ring-center">
        <b>${Math.round(o.pct)}%</b>
        <span>${esc(o.ringLabel || 'цели')}</span>
      </div>
    </div>` : '';

  return `
    <div class="hero-card${toneCls}">
      <div class="hero-top">
        <div class="hero-label">${esc(o.label)}</div>
        ${o.stamp ? `<div class="hero-stamp">${esc(o.stamp)}</div>` : ''}
      </div>
      <div class="hero-body${hasRing ? '' : ' no-ring'}">
        ${ringHtml}
        <div class="hero-main">
          <div class="hero-num">${esc(o.num)}</div>
          <p class="hero-sub">${esc(o.of)}</p>
        </div>
      </div>
      <div class="hero-foot">
        <div class="hero-pill">${esc(o.pill)}</div>
        ${o.btn ? `<button type="button" class="hero-btn" data-act="${o.act}">${esc(o.btn)}</button>` : ''}
      </div>
    </div>`;
}

function pageHead(title, sub, withNav) {
  return `<div class="page-head">
    <h1 class="page-title">${esc(title)}${sub ? `<span>${esc(sub)}</span>` : ''}</h1>
    ${withNav ? `<div class="mnav-pills">
      <button type="button" data-act="mprev" aria-label="Предыдущий месяц">‹</button>
      <button type="button" data-act="mnext" aria-label="Следующий месяц">›</button>
    </div>` : ''}
  </div>`;
}

function section(label, rows, right) {
  if (!rows || !rows.length) return '';
  return `<div class="section-label"><span>${esc(label)}</span>${right ? `<b>${esc(right)}</b>` : ''}</div><div class="list-card">${rows.join('')}</div>`;
}

function finRow(o) {
  const clickable = !!o.act;
  return `<div class="frow${clickable ? ' clickable' : ''}${o.cls ? ' ' + o.cls : ''}"${clickable ? ` data-act="${o.act}" data-id="${esc(o.id || '')}"` : ''}>
    <div class="emo">${o.emo}</div>
    <div class="info">
      <div class="name">${esc(o.name)}</div>
      ${o.meta ? `<div class="meta">${esc(o.meta)}</div>` : ''}
      ${o.progress != null ? `<div class="month-progress"><i style="width:${Math.max(0, Math.min(100, o.progress))}%"></i></div>` : ''}
    </div>
    ${o.amt ? `<div class="amt">${esc(o.amt)}</div>` : ''}
  </div>`;
}

function statTile(value, label, cls) {
  return `<div class="stat-tile${cls ? ' ' + cls : ''}"><b>${esc(value)}</b><span>${esc(label)}</span></div>`;
}

function monthNav(k) {
  return `<div class="mnav">
    <button type="button" data-act="mprev" aria-label="Предыдущий месяц">‹</button>
    <b>${esc(mName(k))}</b>
    <button type="button" data-act="mnext" aria-label="Следующий месяц">›</button>
  </div>`;
}

function leftBlock(k) {
  const c = monCalc(k);
  const earned = c.net + c.gifts;
  const spent = monSpent(k);
  const left = earned * state.rate - spent;
  const neg = left < 0;
  const sign = n => (n < 0 ? '−' : '') + byn(Math.abs(n));
  return `<div class="stats-grid">
    ${statTile(sign(left), 'осталось' + (neg ? ' (минус)' : ''), neg ? 'bad' : 'accent-matcha')}
    ${statTile(byn(earned * state.rate), 'пришло' + (c.gifts ? ' + подарки' : ''))}
    ${statTile(byn(spent), 'потрачено')}
  </div>
  <div class="note-box soft">≈ ${neg ? '−' : ''}${usd(Math.abs(left) / state.rate)} по&nbsp;курсу ${String(state.rate).replace('.', ',')}</div>`;
}

/* ---------- Вкладка: Доходы ---------- */
function viewIncome() {
  const k = finMonth, m = monGet(k), c = monCalc(k);
  const work = (m.items || []).filter(i => !i.gift);
  const gifts = (m.items || []).filter(i => i.gift);
  const pct = m.goal ? (c.gross / m.goal) * 100 : null;

  let html = pageHead('Доходы', mName(k), true) + heroCard({
    stamp: c.tax ? 'налог ' + usd(c.tax) : 'без налога',
    label: 'Заработано за месяц',
    num: usd(c.gross),
    of: '≈ ' + byn(c.gross * state.rate) + (m.goal ? ' · цель ' + usd(m.goal) : ' · цель не задана'),
    pct,
    ringLabel: 'плана',
    pill: c.tax ? 'на руки ' + usd(c.net) : 'вся сумма на руки',
    act: 'monthset',
    btn: 'Цель и налог'
  }) + leftBlock(k);

  if (!m.items.length) {
    html += `<div class="empty"><div class="empty-word">Пусто</div>В этом месяце доходов пока нет.</div>`;
    if (monGet(mShift(k, -1)).items.some(i => !i.gift)) {
      html += `<button type="button" class="btn matcha" data-act="repeat">Повторить ${esc(mName(mShift(k, -1)).toLowerCase())}</button>`;
    }
  }

  const workRows = work.map(i => finRow({
    act: 'edit',
    id: 'inc:' + i.id,
    emo: '💼',
    name: i.name,
    amt: usd(i.amount),
    meta: (i.tax ? 'налог ' + i.tax + '% · на руки ' + usd(i.amount * (1 - i.tax / 100)) : 'без налога') +
      ' · ≈ ' + byn(i.amount * (1 - (i.tax || 0) / 100) * state.rate)
  }));
  if (m.taxFlat) {
    workRows.push(finRow({ act: 'monthset', emo: '🧾', name: 'Налог за месяц', meta: 'одной суммой', amt: '−' + usd(m.taxFlat), cls: 'minus' }));
  }
  html += section('От кого', workRows, work.length ? usd(c.gross) : '');
  html += section('Подарки', gifts.map(i => finRow({ act: 'edit', id: 'inc:' + i.id, emo: '🎁', name: i.name, amt: usd(i.amount), cls: 'plus' })), gifts.length ? usd(c.gifts) : '');
  return html;
}

/* ---------- Вкладка: Расходы ---------- */
function viewCosts() {
  const k = finMonth, m = monGet(k), vars = m.costs || [];
  const fixed = state.fixed.filter(x => activeIn(x, k));
  const subs = state.subs.filter(x => activeIn(x, k));
  const subMonth = total(subs, s => s.month);
  const subYear = total(subs, s => s.year);
  const fixSum = total(fixed, x => x.amount) + subMonth * state.rate;
  const varSum = total(vars, x => x.amount);
  const all = fixSum + varSum;

  let html = pageHead('Расходы', mName(k), true) + heroCard({
    tone: 'slate',
    stamp: 'курс ' + String(state.rate).replace('.', ','),
    label: 'Потрачено за месяц',
    num: byn(all),
    of: '≈ ' + usd(all / state.rate) + ' · постоянные ' + byn(fixSum),
    pct: null,
    pill: 'переменные ' + byn(varSum),
    act: 'rateset',
    btn: 'Курс $'
  }) + leftBlock(k) + subsReminderHtml(subs, subMonth, subYear);

  // Диаграмма по категориям
  const sums = {};
  const put = (id, v) => { const key = catOf(id).id; sums[key] = (sums[key] || 0) + v; };
  fixed.forEach(x => put(x.cat, x.amount));
  vars.forEach(x => put(x.cat, x.amount));
  if (subMonth) put('subs', subMonth * state.rate);
  const parts = Object.keys(sums).filter(id => sums[id] > 0)
    .map(id => ({ cat: catOf(id), sum: sums[id] }))
    .sort((a, b) => b.sum - a.sum);

  if (all > 0) {
    const R = 52, C = 2 * Math.PI * R;
    let acc = 0;
    const circles = parts.map(x => {
      const len = (x.sum / all) * C;
      const seg = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${x.cat.color}" stroke-width="24" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-acc).toFixed(2)}"/>`;
      acc += len;
      return seg;
    }).join('');
    html += `<div class="chart-card">
      <svg viewBox="0 0 140 140" width="164" height="164" aria-label="Расходы по категориям">
        <g transform="rotate(-90 70 70)">${circles}</g>
        <text x="70" y="68" text-anchor="middle" font-size="17" font-weight="700" font-style="italic" fill="#262626">${money(all)}</text>
        <text x="70" y="84" text-anchor="middle" font-size="10" font-weight="700" fill="#5f5f5f">BYN</text>
      </svg>
      <div class="legend">
        ${parts.map(x => `<button type="button" class="lg" data-act="cat" data-id="${esc(x.cat.id)}">
          <i style="background:${x.cat.color}"></i>
          <span>${x.cat.emoji} ${esc(x.cat.name)}</span>
          <em>${Math.round(x.sum / all * 100)}%</em>
          <b>${byn(x.sum)}</b>
        </button>`).join('')}
      </div>
      <button type="button" class="btn small ghost" data-act="catnew">+ Новая категория</button>
    </div>`;
  }

  html += `<div class="section-label"><span>Переменные · ${esc(mName(k))}</span>${vars.length ? `<b>${byn(varSum)}</b>` : ''}</div>`;
  if (vars.length) {
    html += `<div class="list-card">${vars.map(x => finRow({
      act: 'edit', id: 'var:' + x.id, emo: x.cat ? catOf(x.cat).emoji : '🛒', name: x.name, meta: catOf(x.cat).name, amt: byn(x.amount)
    })).join('')}</div>`;
  } else {
    html += `<div class="note-box soft">Пока пусто. Разовые траты за этот месяц добавляются кнопкой «+ Добавить».</div>`;
  }

  const fixedRows = fixed.map(x => finRow({
    act: 'edit', id: 'fix:' + x.id, emo: x.cat ? catOf(x.cat).emoji : '📌', name: x.name, meta: catOf(x.cat).name, amt: byn(x.amount)
  }));
  if (subMonth) {
    fixedRows.push(finRow({ emo: '📱', name: 'Подписки', meta: 'сумма из списка ниже', amt: byn(subMonth * state.rate) }));
  }
  html += section('Постоянные', fixedRows, fixedRows.length ? byn(fixSum) : '');

  html += section('Подписки', subs.map(s => finRow({
    act: 'edit', id: 'sub:' + s.id, emo: '📱', name: s.name,
    amt: s.month ? usd(s.month) + '/мес' : '—',
    meta: [s.year ? 'за год ' + usd(s.year) : '', s.note].filter(Boolean).join(' · ')
  })), usd(subMonth) + '/мес' + (subYear ? ' · год ' + usd(subYear) : ''));

  return html;
}

/* ---------- Умное напоминание про подписки ---------- */
function subsReminderHtml(subs, subMonth, subYear) {
  if (!subs || !subs.length) return '';
  const today = new Date();
  const dayNow = today.getDate();
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const soon = [];
  const annual = [];

  subs.forEach(s => {
    if (s.year) annual.push(s.name + ' (' + usd(s.year) + '/год)');
    const note = String(s.note || '').toLowerCase();
    const match = note.match(/(\d{1,2})\s*числ/);
    if (match) {
      const payDay = +match[1];
      let diff = payDay - dayNow;
      if (diff < 0) diff += daysInMonth;
      if (diff === 0) soon.push(s.name + ' — сегодня');
      else if (diff <= 7) soon.push(s.name + ' — через ' + diff + '\u00A0' + plural(diff, 'день', 'дня', 'дней'));
      else soon.push(s.name + ' — ' + payDay + '-го числа');
    }
  });

  const headline = soon.length ? 'Подписки: скоро списание' : 'Напоминание про подписки';
  const summary = `Активных: ${subs.length} · ${usd(subMonth)}/мес (≈ ${byn(subMonth * state.rate)})` +
    (subYear ? ` · годовые тарифы: ${usd(subYear)}` : '');

  return `<div class="sub-remind">
    <div class="sub-remind-ico">🔔</div>
    <div class="sub-remind-body">
      <div class="sub-remind-title">${esc(headline)}</div>
      <div class="sub-remind-text">${esc(summary)}</div>
      ${(soon.length || annual.length) ? `<div class="sub-remind-pills">
        ${soon.map(x => `<span class="sub-pill soon">${esc(x)}</span>`).join('')}
        ${annual.slice(0, 3).map(x => `<span class="sub-pill">${esc(x)}</span>`).join('')}
        ${annual.length > 3 ? `<span class="sub-pill">+ ещё ${annual.length - 3}</span>` : ''}
      </div>` : ''}
    </div>
  </div>`;
}

/* ---------- График доходов и накоплений за год (с января) ---------- */
const MONTHS_SHORT = ['Янв','Фев','Мар','Апр','Май','Июн','Июл','Авг','Сен','Окт','Ноя','Дек'];
function yearlyChartHtml(year) {
  const keys = Array.from({ length: 12 }, (_, i) => year + '-' + String(i + 1).padStart(2, '0'));
  const incomes = keys.map(k => monCalc(k).gross);
  const saves = keys.map(k => monGet(k).saveMe || 0);
  const maxVal = Math.max(100, ...incomes, ...saves);
  const sumInc = total(incomes, x => x);
  const sumSav = total(saves, x => x);

  const W = 340, H = 138, padL = 6, padR = 6, padT = 10, padB = 22;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;
  const slot = chartW / 12;
  const barW = Math.min(10, slot * 0.36);

  const bars = keys.map((k, i) => {
    const xBase = padL + i * slot + slot / 2;
    const hInc = (incomes[i] / maxVal) * chartH;
    const hSav = (saves[i] / maxVal) * chartH;
    const yInc = padT + chartH - hInc;
    const ySav = padT + chartH - hSav;
    const lblY = H - 6;
    const isNow = k === nowMonth();
    return `
      ${incomes[i] > 0 ? `<rect x="${(xBase - barW - 1).toFixed(1)}" y="${yInc.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, hInc).toFixed(1)}" rx="3" fill="#d6cceb"/>` : ''}
      ${saves[i] > 0 ? `<rect x="${(xBase + 1).toFixed(1)}" y="${ySav.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, hSav).toFixed(1)}" rx="3" fill="#c9d89c"/>` : ''}
      ${incomes[i] === 0 && saves[i] === 0 ? `<rect x="${(xBase - 4).toFixed(1)}" y="${(padT + chartH - 2).toFixed(1)}" width="8" height="2" rx="1" fill="#e5e1d8"/>` : ''}
      <text x="${xBase.toFixed(1)}" y="${lblY}" text-anchor="middle" font-size="9" font-weight="${isNow ? '700' : '500'}" fill="${isNow ? '#18181b' : '#8b877f'}">${MONTHS_SHORT[i]}</text>`;
  }).join('');

  return `<div class="yr-card">
    <div class="yr-head">
      <div>
        <div class="yr-title">Динамика за год</div>
        <div class="yr-sub">доходы и накопления с января</div>
      </div>
      <div class="yr-nav">
        <button type="button" data-act="yprev" aria-label="Предыдущий год">‹</button>
        <b>${year}</b>
        <button type="button" data-act="ynext" aria-label="Следующий год">›</button>
      </div>
    </div>
    <svg class="yr-svg" viewBox="0 0 ${W} ${H}" aria-label="График доходов и накоплений за ${year} год">
      <line x1="${padL}" y1="${padT + chartH}" x2="${W - padR}" y2="${padT + chartH}" stroke="rgba(24,24,27,0.1)" stroke-width="1"/>
      ${bars}
    </svg>
    <div class="yr-legend">
      <span><i style="background:#d6cceb"></i>Доходы (без подарков)</span>
      <span><i style="background:#c9d89c"></i>Отложено</span>
    </div>
    <div class="yr-stats">
      <div class="yr-stat"><b>${usd(sumInc)}</b><span>заработано за ${year}</span></div>
      <div class="yr-stat"><b>${usd(sumSav)}</b><span>отложено за ${year}</span></div>
    </div>
  </div>`;
}

/* ---------- Вкладка: Копилка (Сбережения, Инвестиции, 52 недели) ---------- */
function saveSegHtml() {
  return `<div class="seg-pill three" role="tablist">
    <button type="button" class="${saveSub === 'savings' ? 'on' : ''}" data-act="savesub" data-id="savings">Сбережения</button>
    <button type="button" class="${saveSub === 'invest' ? 'on' : ''}" data-act="savesub" data-id="invest">Инвестиции</button>
    <button type="button" class="${saveSub === 'wealth' ? 'on' : ''}" data-act="savesub" data-id="wealth">52 недели</button>
  </div>`;
}

function viewWealth() {
  const w = state.wealth;
  const doneSet = new Set(w.done || []);
  const amtOf = n => n * w.step;
  const fmt = n => money(n) + '\u00A0' + w.cur;
  const goal = amtOf(1378); // 1+2+...+52 = 1378
  const saved = total(Array.from(doneSet), n => amtOf(n));
  const pct = goal ? (saved / goal) * 100 : 0;
  let nextWeek = null;
  for (let n = 1; n <= 52; n++) { if (!doneSet.has(n)) { nextWeek = n; break; } }

  let html = pageHead('Копилка', '52 недели богатства', false) + saveSegHtml() + heroCard({
    stamp: doneSet.size + ' из 52',
    label: '52 недели богатства',
    num: fmt(saved),
    of: 'из ' + fmt(goal) + ' за год · шаг ' + fmt(w.step),
    pct,
    ringLabel: 'готово',
    pill: doneSet.size === 52 ? 'челлендж закрыт 🎉' : ('осталось ' + fmt(goal - saved)),
    act: 'wset',
    btn: 'Шаг и валюта'
  });

  html += `<div class="stats-grid">
    ${statTile(String(doneSet.size), 'недель закрыто', 'accent-matcha')}
    ${statTile(String(52 - doneSet.size), 'осталось')}
    ${statTile(nextWeek ? fmt(amtOf(nextWeek)) : '—', nextWeek ? (nextWeek + '-я неделя') : 'всё готово')}
  </div>`;

  let jars = '';
  for (let n = 1; n <= 52; n++) {
    const full = doneSet.has(n);
    jars += `<button type="button" class="jar${full ? ' full' : ''}" data-act="wjar" data-id="${n}">
      <i></i><b>${money(amtOf(n))}</b><span>${full ? '✓' : n + ' нед'}</span>
    </button>`;
  }
  html += `<div class="section-label"><span>Нажми на неделю, чтобы отметить</span><b>${esc(w.cur)}</b></div>`;
  html += `<div class="jars">${jars}</div>`;
  return html;
}

function viewInvest() {
  const items = state.invest || [];
  const totalInv = total(items, x => x.amount);
  const byGroup = INVEST_GROUPS.map(g => {
    const list = items.filter(x => (x.group || 'stocks') === g.id);
    return { g, list, sum: total(list, x => x.amount) };
  });

  let html = pageHead('Копилка', 'инвестиции и активы', false) + saveSegHtml() + heroCard({
    stamp: items.length + '\u00A0' + plural(items.length, 'позиция', 'позиции', 'позиций'),
    label: 'Портфель инвестиций',
    num: usd(totalInv),
    of: '≈ ' + byn(totalInv * state.rate) + ' · фонды, крипта и акции',
    pct: null,
    pill: byGroup.filter(x => x.sum > 0).map(x => x.g.name + ' ' + Math.round(totalInv ? (x.sum / totalInv) * 100 : 0) + '%').join(' · ') || 'добавь первую позицию',
    act: 'invadd',
    btn: '+ Позиция'
  });

  if (totalInv > 0) {
    const R = 52, C = 2 * Math.PI * R;
    let acc = 0;
    const parts = byGroup.filter(x => x.sum > 0);
    const circles = parts.map(x => {
      const len = (x.sum / totalInv) * C;
      const seg = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${x.g.color}" stroke-width="24" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-acc).toFixed(2)}"/>`;
      acc += len;
      return seg;
    }).join('');
    html += `<div class="chart-card">
      <svg viewBox="0 0 140 140" width="156" height="156" aria-label="Распределение инвестиций">
        <g transform="rotate(-90 70 70)">${circles}</g>
        <text x="70" y="68" text-anchor="middle" font-size="16" font-weight="700" fill="#18181b">${money(totalInv)}</text>
        <text x="70" y="84" text-anchor="middle" font-size="10" font-weight="700" fill="#6c6a66">USD</text>
      </svg>
      <div class="legend">
        ${parts.map(x => `<div class="lg" style="cursor:default">
          <i style="background:${x.g.color}"></i>
          <span>${x.g.emo} ${esc(x.g.name)}</span>
          <em>${Math.round(x.sum / totalInv * 100)}%</em>
          <b>${usd(x.sum)}</b>
        </div>`).join('')}
      </div>
    </div>`;
  } else {
    html += `<div class="empty"><div class="empty-word">Портфель</div>Добавь фонды, криптовалюту или акции — здесь появится распределение.</div>`;
  }

  byGroup.forEach(({ g, list, sum }) => {
    html += `<div class="section-label"><span>${g.emo} ${esc(g.name)}</span><b>${list.length ? usd(sum) : 'пусто'}</b></div>`;
    if (list.length) {
      html += `<div class="list-card">${list.map(x => finRow({
        act: 'edit',
        id: 'inv:' + x.id,
        emo: g.emo,
        name: x.name,
        meta: x.note || ('≈ ' + byn((x.amount || 0) * state.rate)),
        amt: usd(x.amount || 0)
      })).join('')}</div>`;
    } else {
      html += `<div class="note-box soft">В разделе «${esc(g.name)}» пока ничего нет.</div>`;
    }
  });

  html += `<button type="button" class="btn matcha" data-act="invadd">+ Добавить в инвестиции</button>`;
  return html;
}

function viewSavings() {
  if (saveSub === 'invest') return viewInvest();
  if (saveSub === 'wealth') return viewWealth();
  const g = state.goal;
  const saved = total(state.accounts, a => a.amount);
  const exp = total(state.expected, e => e.amount);
  let html = '';

  if (!g) {
    html += pageHead('Копилка', 'цель и накопления', false) + saveSegHtml() + `<div class="empty"><div class="empty-word">Цель?</div>Цель накоплений пока не задана.</div>
      <button type="button" class="btn matcha" data-act="goalset">Поставить цель</button>`;
  } else {
    const left = Math.max(0, g.amount - saved);
    const n = g.deadline ? Math.max(1, mDiff(nowMonth(), g.deadline)) : null;
    const pct = g.amount ? (saved / g.amount) * 100 : 0;
    html += pageHead('Копилка', g.name, false) + saveSegHtml() + heroCard({
      ringColor: '#c9d89c',
      stamp: g.deadline ? 'до ' + mNameGen(g.deadline) : 'без срока',
      label: '🎯 ' + g.name,
      num: usd(saved),
      of: 'из ' + usd(g.amount),
      pct,
      ringLabel: 'накоплено',
      pill: left ? 'осталось ' + usd(left) : 'цель закрыта 🎉',
      act: 'goalset',
      btn: 'Изменить цель'
    });
    if (n && left) {
      html += `<div class="stats-grid">
        ${statTile(usd(Math.ceil(left / n)), 'нужно в месяц', 'accent-lavender')}
        ${statTile(String(n), plural(n, 'месяц', 'месяца', 'месяцев') + ' до срока')}
        ${statTile(exp ? usd(Math.ceil(Math.max(0, left - exp) / n)) : '—', 'если придёт ожидаемое')}
      </div>`;
    }
  }

  html += yearlyChartHtml(chartYear);

  html += section('Ожидается', state.expected.map(e => finRow({
    act: 'edit', id: 'exp:' + e.id, emo: '⏳', name: e.name, meta: 'в накопленное пока не входит', amt: '~' + usd(e.amount)
  })), exp ? '~' + usd(exp) : '');

  html += section('Счета', state.accounts.map(a => finRow({
    act: 'edit', id: 'acc:' + a.id, emo: '🏦', name: a.name, amt: usd(a.amount)
  })), usd(saved));

  // Отдельно накопления по месяцам
  const keys = Object.keys(state.months).filter(k => {
    const m = state.months[k];
    return m.saveMe != null || m.plan;
  });
  if (!keys.includes(nowMonth())) keys.push(nowMonth());
  keys.sort().reverse();

  const totalSavedByMonth = total(keys.map(k => state.months[k]), m => m && m.saveMe);
  html += `<div class="lab-bar lavender"><span>Накопления по месяцам</span><em>${totalSavedByMonth ? 'внесено ' + usd(totalSavedByMonth) : ''}</em></div>`;
  html += `<div class="list-card">` + keys.map(k => {
    const m = monGet(k);
    const parts = [];
    parts.push(m.saveMe == null ? 'не вписано' : 'отложено');
    if (m.plan) parts.push('планка ' + usd(m.plan));
    const progress = m.plan ? Math.min(100, Math.round(((m.saveMe || 0) / m.plan) * 100)) : null;
    return finRow({
      act: 'edit',
      id: 'sav:' + k,
      emo: '📅',
      name: mName(k),
      meta: parts.join(' · '),
      amt: m.saveMe ? '+' + usd(m.saveMe) : (m.plan ? 'план' : ''),
      cls: m.saveMe ? 'plus' : '',
      progress: m.saveMe && m.plan ? progress : null
    });
  }).join('') + `</div>`;
  html += `<button type="button" class="btn ghost" data-act="savadd">+ Добавить месяц в накопления</button>`;
  return html;
}

/* ---------- Вкладка: Кредит ---------- */
function rateAt(k) {
  const L = state.loan;
  return L.graceEnd && k > L.graceEnd ? L.rate2 : L.rate1;
}
function planAt(k, bal) {
  const L = state.loan;
  const i = bal * rateAt(k) / 1200;
  if (L.deferEnd && k <= L.deferEnd) return i;
  return Math.max(i, (L.graceEnd && k <= L.graceEnd ? L.pay1 || L.pay2 : L.pay2) || 0);
}
const loanReady = () => {
  const L = state.loan;
  return !!(L.graceEnd && L.pay2 > 0);
};
function payoff(bal, extra, from) {
  let k = from || mShift(nowMonth(), 1), n = 0, int = 0;
  while (bal > 0.5) {
    if (n >= 720) return null;
    const i = bal * rateAt(k) / 1200;
    int += i;
    bal -= Math.min(bal, planAt(k, bal) + (extra || 0) - i);
    n++;
    k = mShift(k, 1);
  }
  return { n, int, end: mShift(k, -1) };
}
function applyPay(p) {
  const L = state.loan;
  const k = p.date.slice(0, 7);
  const i = L.balance * rateAt(k) / 1200;
  p.interest = Math.min(p.amount, i);
  p.principal = Math.min(L.balance, p.amount - p.interest);
  p.shorter = null;
  p.saved = null;
  if (loanReady()) {
    const usual = Math.min(L.balance, planAt(k, L.balance) - i);
    const next = mShift(k, 1);
    const before = payoff(L.balance - usual, 0, next);
    const after = payoff(L.balance - p.principal, 0, next);
    if (before && after) {
      p.shorter = before.n - after.n;
      p.saved = before.int - after.int;
    }
  }
  L.balance -= p.principal;
}

const annuity = (b, r, n) => (r ? b * r / (1 - Math.pow(1 + r, -n)) : b / n);
const extraByn = e => (e.cur === 'usd' ? e.amt * state.rate : e.amt);

let _endCache = { key: '', end: '' };
function loanEnd() {
  const L = state.loan;
  if (L.endMonth) return L.endMonth;
  const key = [L.balance, L.rate1, L.rate2, L.deferEnd, L.graceEnd, L.pay1, L.pay2].join('|');
  if (_endCache.key === key) return _endCache.end;
  let best = '2046-08', err = Infinity;
  if (L.pay1 || L.pay2) {
    for (let k = '2040-01'; k <= '2052-12'; k = mShift(k, 1)) {
      const b = loanSim([], false, null, k);
      const e = (L.pay1 && b.payY2 ? Math.abs(b.payY2 - L.pay1) : 0) + (L.pay2 && b.pay3 ? Math.abs(b.pay3 - L.pay2) : 0);
      if (e < err) { err = e; best = k; }
    }
  }
  _endCache = { key, end: best };
  return best;
}
function loanSim(extras, keepPay, basePay3, endOverride) {
  const L = state.loan;
  const end = endOverride || loanEnd();
  const first = mShift(nowMonth(), 1);
  const ex = {};
  (extras || []).forEach(e => {
    const k = e.month < first ? first : e.month;
    ex[k] = (ex[k] || 0) + extraByn(e);
  });
  let bal = L.balance, k = first, int = 0, n = 0, pay3 = null, payY2 = null;
  const pays = {};
  while (bal > 0.5 && n < 720) {
    if (ex[k]) bal = Math.max(0, bal - ex[k]);
    if (bal <= 0.5) break;
    const r = rateAt(k) / 1200;
    const i = bal * r;
    const left = Math.max(1, mDiff(k, end) + 1);
    let pay;
    if (L.deferEnd && k <= L.deferEnd) pay = i;
    else if (keepPay && basePay3 && L.graceEnd && k > L.graceEnd) pay = basePay3;
    else pay = annuity(bal, r, left);
    if (L.deferEnd && k > L.deferEnd && payY2 === null) payY2 = pay;
    if (L.graceEnd && k > L.graceEnd && pay3 === null) pay3 = pay;
    pays[k] = pay;
    int += i;
    bal -= Math.min(bal, pay - i);
    n++;
    k = mShift(k, 1);
  }
  return { int, pay3, payY2, pays, end: mShift(k, -1), n };
}

function loanCalcHtml() {
  const L = state.loan;
  const ex = (L.extras || []).slice().sort((a, b) => a.month.localeCompare(b.month));
  const low = k => mName(k).toLowerCase();
  const gen = k => MONTHS_GEN[+k.slice(5) - 1] + ' ' + k.slice(0, 4);
  const base = loanSim([], false);
  const y3 = L.graceEnd ? mShift(L.graceEnd, 1) : null;

  let html = `<div class="lab-bar matcha"><span>Калькулятор досрочных взносов</span><em>в тело кредита</em></div>`;
  if (base.pay3 && y3 && nowMonth() <= L.graceEnd) {
    const per = loanSim([{ month: L.graceEnd, amt: 1000, cur: 'usd' }], false);
    html += `<div class="note-box slate">Ориентир: каждые <b>1&nbsp;000&nbsp;$</b> (≈ ${byn(1000 * state.rate)} по&nbsp;курсу ${String(state.rate).replace('.', ',')}), внесённые в&nbsp;тело до&nbsp;${esc(gen(y3))}, уменьшают платёж с&nbsp;3-го года примерно на&nbsp;<b>${money(base.pay3 - per.pay3)}&nbsp;BYN</b> в&nbsp;месяц, а&nbsp;проценты за&nbsp;весь срок — примерно на&nbsp;<b>${byn(base.int - per.int)}</b>.</div>`;
  }

  if (ex.length) {
    const sum = total(ex, extraByn);
    const cut = loanSim(ex, false);
    const fast = loanSim(ex, true, base.pay3);
    const last = ex[ex.length - 1].month;
    const after = y3 && last >= y3 ? mShift(last, 1) : y3;
    html += section('Твой план взносов', ex.map(e => finRow({
      act: 'edit', id: 'ext:' + e.id, emo: '💰',
      name: e.cur === 'usd' ? usd(e.amt) : byn(e.amt),
      meta: mName(e.month) + (e.cur === 'usd' ? ' · ≈ ' + byn(extraByn(e)) : '')
    })), byn(sum) + ' ≈ ' + usd(sum / state.rate));

    html += `<div class="note-box">
      <h4>Вариант 1. Уменьшить платёж</h4>
      <p>
        ${base.payY2 && cut.payY2 && Math.round(base.payY2) !== Math.round(cut.payY2) ? `Платёж во 2-й год: ${money(base.payY2)} → <b>${money(cut.payY2)}&nbsp;BYN</b><br>` : ''}
        ${after && base.pays[after] ? `Платёж с ${esc(gen(after))}: ${money(base.pays[after])} → <b>${money(cut.pays[after] || 0)}&nbsp;BYN</b> (−${money(base.pays[after] - (cut.pays[after] || 0))} в месяц)<br>` : ''}
        Проценты за&nbsp;весь срок меньше на&nbsp;≈ <b>${byn(base.int - cut.int)}</b>
      </p>
      <h4>Вариант 2. Платить как раньше и&nbsp;закрыть раньше</h4>
      <p>
        Платёж с&nbsp;3-го года остаётся ${money(base.pay3 || 0)}&nbsp;BYN, последний платёж — <b>${esc(low(fast.end))}</b> вместо ${esc(gen(base.end))}
        ${base.n > fast.n ? ` (на ${years(base.n - fast.n)} раньше)` : ''}<br>
        Проценты за&nbsp;весь срок меньше на&nbsp;≈ <b>${byn(base.int - fast.int)}</b>
      </p>
    </div>`;
  } else {
    html += `<div class="note-box soft">Добавь взносы, которые планируешь внести в&nbsp;тело кредита, и&nbsp;здесь появится расчёт: насколько уменьшится платёж или на&nbsp;сколько раньше закроется кредит.</div>`;
  }

  html += `<button type="button" class="btn ghost" data-act="lxadd">+ Добавить взнос в план</button>`;
  html += `<div class="section-label"><span>Как это работает</span></div>
  <div class="note-box soft">
    <p>• <b>Пока ставка 1%</b> (${L.graceEnd ? 'до ' + esc(gen(mShift(L.graceEnd, 1))) : 'до конца льготы'}), деньги в&nbsp;кредите почти не дорожают: внести взнос сейчас или в&nbsp;конце льготного периода — разница около 1% от&nbsp;суммы в&nbsp;год.</p>
    <p>• <b>С&nbsp;3-го года</b> каждый месяц, пока сумма лежит в&nbsp;долге, стоит примерно 1,3% от&nbsp;неё (15,4% в&nbsp;год). После перехода на&nbsp;15,4% чем раньше внесён взнос, тем больше экономия.</p>
    <p>• <b>Сокращать срок</b> выгоднее по&nbsp;процентам, а&nbsp;<b>уменьшать платёж</b> делает каждый месяц легче.</p>
    <p>• Ставка после льготы <b>плавающая</b> (ставка рефинансирования + 6,15). Курс здесь — ${String(state.rate).replace('.', ',')}&nbsp;BYN за&nbsp;1&nbsp;$.</p>
  </div>`;
  return html;
}

function viewLoan() {
  const L = state.loan;
  const pc = x => String(x).replace('.', ',') + '%';
  if (!L.balance && !(L.payments || []).length) {
    return `<div class="empty"><div class="empty-word">Кредит</div>Параметры кредита пока не заполнены.</div>
      <button type="button" class="btn butter" data-act="loanset">Вписать параметры кредита</button>`;
  }

  const now = nowMonth();
  const paid = total(L.payments, p => p.amount);
  const since = k => 'BYN/мес с ' + MONTHS_GEN[+k.slice(5) - 1] + ' ' + k.slice(0, 4);

  let html = pageHead('Кредит', 'график и досрочные взносы', false) + heroCard({
    stamp: pc(rateAt(now)) + ' сейчас',
    label: 'Остаток долга',
    num: byn(L.balance),
    of: L.graceEnd
      ? (now > L.graceEnd ? 'льготный период закончился' : 'льгота ' + pc(L.rate1) + ' по ' + mName(L.graceEnd).toLowerCase())
      : 'не указан конец льготы',
    pct: null,
    pill: paid ? 'внесено ' + byn(paid) : 'платежей пока нет',
    act: 'loanset',
    btn: 'Параметры'
  });

  if (!loanReady()) {
    html += `<div class="stats-grid">
      ${statTile(money(L.balance * L.rate1 / 1200), 'BYN · проценты под ' + pc(L.rate1))}
      ${statTile(money(L.balance * L.rate2 / 1200), 'BYN · проценты под ' + pc(L.rate2), 'bad')}
      ${statTile(money(paid), 'BYN внесено всего')}
    </div>
    <div class="note-box soft">Чтобы посчитать срок и&nbsp;переплату, укажи в&nbsp;«Параметрах» последний месяц льготной ставки и&nbsp;платёж после неё.</div>`;
  } else {
    const boxes = [statTile(money(planAt(now, L.balance)), 'BYN · платёж сейчас', 'accent-slate')];
    if (L.deferEnd && now <= L.deferEnd && L.pay1) boxes.push(statTile(money(L.pay1), since(mShift(L.deferEnd, 1))));
    if (now <= L.graceEnd) boxes.push(statTile(money(L.pay2), since(mShift(L.graceEnd, 1)), 'bad'));
    while (boxes.length < 3) boxes.push(statTile(money(paid), 'BYN внесено всего'));
    const base = payoff(L.balance, 0);
    html += `<div class="stats-grid">${boxes.join('')}</div>`;
    html += `<div class="note-box">${base
      ? `По&nbsp;графику долг закроется через <b>${years(base.n)}</b> (${esc(mName(base.end).toLowerCase())}). На&nbsp;проценты уйдёт ≈ <b>${byn(base.int)}</b>.`
      : 'Плановый платёж не покрывает проценты — проверь цифры в «Параметрах».'}</div>`;
    if (base) {
      html += section('Если платить сверх графика', [500, 1000, 2000].map(add => {
        const x = payoff(L.balance, add);
        return finRow({
          emo: '⚡',
          name: '+' + byn(add) + ' в месяц',
          meta: 'быстрее на ' + years(base.n - x.n) + ' · процентов меньше на ≈ ' + byn(base.int - x.int)
        });
      }));
    }
  }

  if (loanReady()) html += loanCalcHtml();

  html += section('История платежей', L.payments.slice().reverse().map(p => finRow({
    act: 'edit', id: 'pay:' + p.id, emo: '💳', name: byn(p.amount),
    meta: 'в долг ' + byn(p.principal) + ' · проценты ' + byn(p.interest) + ' · ' + nearDate(p.date) +
      (p.shorter > 0 ? ' · короче на ' + years(p.shorter) : '') +
      (p.saved > 1 ? ' · экономия ≈ ' + byn(p.saved) : '')
  })), paid ? byn(paid) : '');

  return html + `<div class="note-box soft">Расчёт ориентировочный: банк считает проценты по&nbsp;дням, а&nbsp;ставка после льготного периода плавающая.</div>`;
}

/* ---------- Вкладка: Данные (только самое важное) ---------- */
function viewData() {
  let html = pageHead('Данные', 'аккаунт и копия', false);

  html += `<div class="lab-bar dark"><span>Аккаунт</span><em>${cloudOn() ? 'в облаке' : 'вход'}</em></div>`;
  if (!cloudOn()) {
    html += `<div class="card">
      <div class="meta" style="font-size:13px;color:var(--text-soft);margin-bottom:12px;line-height:1.45">
        Войди или создай аккаунт — данные будут сами сохраняться и&nbsp;открываться с&nbsp;любого устройства.
      </div>
      <button type="button" class="btn matcha" data-act="authOpen">Войти в аккаунт</button>
      <button type="button" class="btn ghost" data-act="authSignup">Создать аккаунт</button>
    </div>`;
  } else {
    html += `<div class="card">
      <div class="note-box lavender" style="margin-bottom:12px">
        <b>${esc(authUser.email)}</b><br>
        <span id="cloudStatus" style="font-size:12px;color:var(--text-soft)">${esc(cloudStatusText())}</span>
      </div>
      <button type="button" class="btn matcha" data-act="cloudSyncNow">Синхронизировать</button>
      <button type="button" class="btn danger" data-act="authOut">Выйти</button>
    </div>`;
  }

  html += `<div class="list-card" style="margin-top:12px">
    ${finRow({ act: 'rateset', emo: '💱', name: 'Курс доллара', meta: 'нажми, чтобы изменить', amt: '1 $ = ' + String(state.rate).replace('.', ',') + ' BYN' })}
  </div>`;

  html += `<div class="section-label"><span>Резервная копия</span></div>`;
  html += `<div class="card">
    <button type="button" class="btn lavender" data-act="exportFile">Скачать файл (.json)</button>
    <button type="button" class="btn ghost" data-act="exportCopy">Скопировать данные в буфер</button>
    <button type="button" class="btn ghost" data-act="importOpen">Загрузить из JSON</button>
  </div>`;
  return html;
}

/* ---------- Модальные формы (bottom sheet) ---------- */
function formSheet(cfg) {
  formCfg = cfg;
  formState = {};
  const inputHtml = f => `${f.lab ? `<div class="lab">${esc(f.lab)}</div>` : ''}
    <input class="inp" id="ff_${f.key}" ${
      f.mode === 'num' ? 'inputmode="decimal"' :
      f.mode === 'month' ? 'type="month"' :
      f.mode === 'date' ? 'type="date"' :
      f.mode === 'password' ? 'type="password"' :
      `maxlength="${f.max || 80}"`
    } placeholder="${esc(f.ph || '')}" autocomplete="off" value="${esc(f.value == null ? '' : f.value)}">`;

  const textareaHtml = f => `${f.lab ? `<div class="lab">${esc(f.lab)}</div>` : ''}
    <textarea class="inp" id="ff_${f.key}" placeholder="${esc(f.ph || '')}">${esc(f.value || '')}</textarea>`;

  const renderField = f => (f.mode === 'textarea' ? textareaHtml(f) : inputHtml(f));

  let html = `<div class="sheet-grab"></div>
    <div class="sheet-head"><h2>${esc(cfg.title)}</h2><button type="button" class="sheet-x" id="sheetClose" aria-label="Закрыть">×</button></div>`;
  html += (cfg.fields || []).filter(f => !f.after).map(renderField).join('');
  (cfg.chips || []).forEach(c => {
    formState[c.key] = c.value;
    html += `${c.lab ? `<div class="lab">${esc(c.lab)}</div>` : ''}
      <div class="chips" data-group="${c.key}">
        ${c.items.map(it => `<button type="button" class="chip${String(it[0]) === String(c.value) ? ' on' : ''}" data-chip="${c.key}" data-val="${esc(it[0])}">${it[1]}</button>`).join('')}
      </div>`;
  });
  html += (cfg.fields || []).filter(f => f.after).map(renderField).join('');
  html += `<div class="sheet-actions">
    <button type="button" class="btn matcha" id="sheetSave">${esc(cfg.ok || 'Сохранить')}</button>
    ${cfg.del ? `<button type="button" class="btn danger" id="sheetDel">${esc(cfg.delLabel || 'Удалить')}</button>` : ''}
  </div>`;

  const backdrop = $('sheetBackdrop');
  const sheet = $('sheet');
  sheet.innerHTML = html;
  backdrop.hidden = false;
  requestAnimationFrame(() => backdrop.classList.add('is-open'));
  document.body.classList.add('sheet-open');

  checkValid();
  if (!cfg.del && !cfg.quiet) {
    setTimeout(() => {
      const inp = sheet.querySelector('input, textarea');
      if (inp) inp.focus();
    }, 180);
  }
}

function closeSheet() {
  const backdrop = $('sheetBackdrop');
  backdrop.classList.remove('is-open');
  document.body.classList.remove('sheet-open');
  setTimeout(() => { backdrop.hidden = true; }, 200);
  formCfg = null;
}

function formValues() {
  const v = Object.assign({}, formState);
  (formCfg.fields || []).forEach(f => {
    const el = $('ff_' + f.key);
    v[f.key] = el ? el.value.trim() : '';
  });
  return v;
}

function checkValid() {
  const btn = $('sheetSave');
  if (!btn || !formCfg) return;
  btn.disabled = formCfg.valid ? !formCfg.valid(formValues()) : false;
}

function incomeForm(k, it) {
  const t = it ? it.tax || 0 : 0;
  formSheet({
    title: it ? 'Изменить доход' : 'Новый доход · ' + mName(k).toLowerCase(),
    ok: it ? 'Сохранить' : 'Добавить',
    fields: [
      { key: 'name', ph: 'От кого, например Инна', value: it && it.name },
      { key: 'amount', ph: 'Сумма, $', mode: 'num', value: it && it.amount },
      { key: 'taxOther', ph: 'Свой процент налога', mode: 'num', value: t !== 0 && t !== 10 ? t : '', after: true }
    ],
    chips: [
      { key: 'kind', value: it && it.gift ? 'gift' : 'work', items: [['work', '💼 Заработок'], ['gift', '🎁 Подарок']] },
      { key: 'tax', value: t === 0 ? '0' : t === 10 ? '10' : 'x', items: [['0', 'Без налога'], ['10', 'Налог 10%'], ['x', 'Свой %']] }
    ],
    valid: v => !!v.name && pos(v.amount) && (v.kind === 'gift' || v.tax !== 'x' || parseNum(v.taxOther) >= 0),
    save: v => {
      const data = {
        name: v.name,
        amount: parseNum(v.amount),
        gift: v.kind === 'gift',
        tax: v.kind === 'gift' ? 0 : (v.tax === 'x' ? parseNum(v.taxOther) : +v.tax)
      };
      if (it) Object.assign(it, data);
      else monMake(k).items.push(Object.assign({ id: newId() }, data));
    },
    del: it ? () => { const m = monMake(k); m.items = m.items.filter(x => x !== it); } : null
  });
}

function addCat(name, emoji) {
  const c = { id: newId(), name, emoji, color: PALETTE[state.cats.length % PALETTE.length] };
  state.cats.push(c);
  return c;
}

function catForm(it) {
  formSheet({
    title: it ? 'Категория' : 'Новая категория',
    ok: it ? 'Сохранить' : 'Добавить',
    fields: [{ key: 'name', ph: 'Название, например кафе', value: it && it.name }],
    chips: [{ key: 'emoji', value: it ? it.emoji : '🏷️', items: CAT_EMOJI.map(e => [e, e]) }],
    valid: v => !!v.name,
    save: v => {
      if (it) { it.name = v.name; it.emoji = v.emoji; }
      else addCat(v.name, v.emoji);
    },
    del: it && it.id !== 'subs' ? () => { state.cats.splice(state.cats.indexOf(it), 1); } : null
  });
}

function simpleForm(list, it, o) {
  formSheet({
    title: it ? o.edit : o.add,
    ok: it ? 'Сохранить' : 'Добавить',
    fields: [
      { key: 'name', ph: o.namePh, value: it && it.name },
      { key: 'amount', ph: o.amountPh, mode: 'num', value: it && it.amount }
    ].concat(o.cats ? [{ key: 'newCat', ph: 'Название новой категории', after: true }] : []),
    chips: o.cats ? [{
      key: 'cat',
      value: it && it.cat ? catOf(it.cat).id : 'none',
      items: [['none', 'Без категории']].concat(state.cats.map(c => [c.id, c.emoji + ' ' + esc(c.name)]), [['new', '＋ Новая']])
    }] : null,
    valid: v => !!v.name && parseNum(v.amount) >= 0 && (!o.cats || v.cat !== 'new' || !!v.newCat),
    save: v => {
      const data = { name: v.name, amount: parseNum(v.amount) };
      if (o.cats) data.cat = v.cat === 'new' ? addCat(v.newCat, '🏷️').id : (v.cat === 'none' ? null : v.cat);
      if (it) Object.assign(it, data);
      else list.push(Object.assign({ id: newId() }, data, o.from ? { from: o.from } : {}));
    },
    del: it ? () => { if (o.stop) stopItem(list, it); else list.splice(list.indexOf(it), 1); } : null,
    delLabel: o.stop ? 'Больше не плачу, убрать с этого месяца' : null
  });
  if (o.cats) {
    const box = $('ff_newCat');
    const syncVis = () => { if (box) box.style.display = formState.cat === 'new' ? '' : 'none'; };
    syncVis();
    const grp = $('sheet').querySelector('[data-group="cat"]');
    if (grp) grp.addEventListener('click', () => setTimeout(() => { syncVis(); if (formState.cat === 'new' && box) box.focus(); }, 0));
  }
}

function subForm(it) {
  formSheet({
    title: it ? 'Изменить подписку' : 'Новая подписка',
    ok: it ? 'Сохранить' : 'Добавить',
    fields: [
      { key: 'name', ph: 'Название, например iCloud+', value: it && it.name },
      { key: 'month', ph: 'Цена за месяц, $', mode: 'num', value: it && it.month },
      { key: 'year', ph: 'Цена за год, $ (если есть)', mode: 'num', value: it && it.year },
      { key: 'note', ph: 'Дата оплаты или заметка', value: it && it.note }
    ],
    valid: v => !!v.name && optNum(v.month) && optNum(v.year),
    save: v => {
      const data = { name: v.name, month: numOrNull(v.month), year: numOrNull(v.year), note: v.note };
      if (it) Object.assign(it, data);
      else state.subs.push(Object.assign({ id: newId(), from: finMonth }, data));
    },
    del: it ? () => { stopItem(state.subs, it); } : null,
    delLabel: 'Больше не плачу, убрать с этого месяца'
  });
}

function payForm(it) {
  const L = state.loan;
  formSheet({
    title: it ? 'Изменить платёж' : 'Платёж по кредиту',
    ok: it ? 'Сохранить' : 'Внести',
    fields: [
      { key: 'amount', ph: 'Сколько заплатили, BYN', mode: 'num', value: it && it.amount },
      { key: 'date', lab: 'Когда', mode: 'date', value: it ? it.date : keyOf(new Date()) }
    ],
    valid: v => pos(v.amount) && !!v.date,
    save: v => {
      if (it) L.balance += it.principal;
      const p = it || { id: newId() };
      p.amount = parseNum(v.amount);
      p.date = v.date;
      applyPay(p);
      if (!it) L.payments.push(p);
    },
    del: it ? () => { L.balance += it.principal; L.payments.splice(L.payments.indexOf(it), 1); } : null
  });
}

function extraForm(e) {
  const L = state.loan;
  formSheet({
    title: e ? 'Взнос в тело кредита' : 'Новый взнос в план',
    ok: e ? 'Сохранить' : 'Добавить',
    fields: [
      { key: 'amt', ph: 'Сумма', mode: 'num', value: e && e.amt },
      { key: 'month', lab: 'Когда внести', mode: 'month', value: e ? e.month : mShift(nowMonth(), 1), after: true }
    ],
    chips: [{ key: 'cur', value: e ? e.cur : 'usd', items: [['usd', 'в $'], ['byn', 'в BYN']] }],
    valid: v => pos(v.amt) && /^\d{4}-\d{2}$/.test(v.month),
    save: v => {
      const data = { amt: parseNum(v.amt), cur: v.cur, month: v.month };
      if (e) Object.assign(e, data);
      else L.extras.push(Object.assign({ id: newId() }, data));
    },
    del: e ? () => { L.extras = L.extras.filter(x => x !== e); } : null
  });
}

function savingsMonthForm(key) {
  const m = key ? monGet(key) : {};
  formSheet({
    title: key ? 'Отложено · ' + mName(key).toLowerCase() : 'Накопления за месяц',
    quiet: !!key,
    fields: (key ? [] : [{ key: 'month', lab: 'Месяц', mode: 'month', value: nowMonth() }]).concat([
      { key: 'me', lab: 'Отложено за месяц, $', mode: 'num', value: m.saveMe },
      { key: 'plan', lab: 'Планка: сколько должно быть за месяц, $', mode: 'num', value: m.plan }
    ]),
    valid: v => (key || /^\d{4}-\d{2}$/.test(v.month)) && optNum(v.me) && optNum(v.plan),
    save: v => {
      const target = key || v.month;
      const x = monMake(target);
      x.saveMe = numOrNull(v.me);
      x.plan = numOrNull(v.plan);
    }
  });
}

function investForm(it) {
  formSheet({
    title: it ? 'Изменить позицию' : 'Новая инвестиция',
    ok: it ? 'Сохранить' : 'Добавить',
    fields: [
      { key: 'name', ph: 'Например, ETF, Bitcoin или акция компании', value: it && it.name },
      { key: 'amount', ph: 'Текущая сумма, $', mode: 'num', value: it && it.amount },
      { key: 'note', ph: 'Заметка (количество, тикер, брокер)', value: it && it.note, after: true }
    ],
    chips: [{
      key: 'group',
      value: it && it.group ? it.group : 'stocks',
      items: INVEST_GROUPS.map(g => [g.id, g.emo + ' ' + g.name])
    }],
    valid: v => !!v.name && parseNum(v.amount) >= 0,
    save: v => {
      const data = { name: v.name, amount: parseNum(v.amount), group: v.group, note: v.note };
      if (it) Object.assign(it, data);
      else (state.invest = state.invest || []).push(Object.assign({ id: newId() }, data));
    },
    del: it ? () => { state.invest = (state.invest || []).filter(x => x !== it); } : null
  });
}

function openAdd() {
  if (activeTab === 'income') incomeForm(finMonth);
  else if (activeTab === 'loan') {
    if (state.loan.balance) payForm();
    else handleAct('loanset');
  } else if (activeTab === 'savings' && saveSub === 'invest') {
    investForm();
  } else if (activeTab === 'savings' && saveSub === 'wealth') {
    handleAct('wset');
  } else if (activeTab === 'savings') {
    formSheet({
      title: 'Добавить в накопления',
      ok: 'Добавить',
      fields: [
        { key: 'name', ph: 'Название, например Альфа-банк' },
        { key: 'amount', ph: 'Сумма, $', mode: 'num' }
      ],
      chips: [{ key: 'kind', value: 'acc', items: [['acc', '🏦 Счёт'], ['exp', '⏳ Ожидаемые']] }],
      valid: v => !!v.name && parseNum(v.amount) >= 0,
      save: v => { (v.kind === 'acc' ? state.accounts : state.expected).push({ id: newId(), name: v.name, amount: parseNum(v.amount) }); }
    });
  } else if (activeTab === 'costs') {
    formSheet({
      title: 'Новый расход',
      ok: 'Дальше',
      quiet: true,
      fields: [],
      chips: [{ key: 'kind', value: 'var', items: [['var', '🛒 Переменный'], ['fix', '📌 Постоянный'], ['sub', '📱 Подписка']] }],
      valid: () => true,
      save: v => {
        setTimeout(() => {
          if (v.kind === 'sub') subForm();
          else if (v.kind === 'fix') simpleForm(state.fixed, null, { add: 'Постоянный расход', namePh: 'Название, например маникюр', amountPh: 'Сумма в месяц, BYN', from: finMonth, cats: true });
          else {
            const m = monMake(finMonth);
            m.costs = m.costs || [];
            simpleForm(m.costs, null, { add: 'Расход · ' + mName(finMonth).toLowerCase(), namePh: 'На что, например заказ на ВБ', amountPh: 'Сумма, BYN', cats: true });
          }
        }, 230);
      }
    });
  } else {
    handleAct('rateset');
  }
}

/* ---------- Импорт / экспорт ---------- */
function importJsonText(raw) {
  const parsed = JSON.parse(raw);
  if (parsed && parsed.fin && parsed.fin.months) {
    const extra = Object.assign({}, parsed);
    delete extra.fin;
    if (Object.keys(extra).length) {
      window.__plannerExtra = extra;
      try { localStorage.setItem('money-app-extra-v1', JSON.stringify(extra)); } catch (e) {}
    }
    state = parsed.fin;
    finMigrate();
  } else if (parsed && parsed.months) {
    // Определяем компактный формат таблицы (массивы) или полный формат приложения (объекты)
    const firstKey = Object.keys(parsed.months)[0];
    const sample = firstKey && parsed.months[firstKey];
    const isSeed = sample && Array.isArray(sample.items) && sample.items.length && Array.isArray(sample.items[0]);
    state = isSeed ? buildFromSeed(parsed) : parsed;
    finMigrate();
  } else {
    throw new Error('Непонятный формат JSON');
  }
  save();
  render();
}

/* ---------- Действия ---------- */
function handleAct(act, id) {
  const L = state.loan;
  if (act === 'mprev' || act === 'mnext') {
    finMonth = mShift(finMonth, act === 'mprev' ? -1 : 1);
    buzz('light');
    render();
  } else if (act === 'yprev' || act === 'ynext') {
    chartYear += act === 'yprev' ? -1 : 1;
    buzz('light');
    render();
  } else if (act === 'repeat') {
    const prev = monGet(mShift(finMonth, -1));
    const m = monMake(finMonth);
    prev.items.filter(i => !i.gift).forEach(i => m.items.push({ id: newId(), name: i.name, amount: i.amount, tax: i.tax || 0, gift: false }));
    if (!m.goal && prev.goal) m.goal = prev.goal;
    buzz('medium');
    save();
    render();
    toast('Доходы скопированы');
  } else if (act === 'monthset') {
    const m = monGet(finMonth);
    formSheet({
      title: mName(finMonth),
      quiet: true,
      fields: [
        { key: 'goal', lab: 'Цель заработать за месяц, $', ph: 'Например, 2500', mode: 'num', value: m.goal },
        { key: 'taxFlat', lab: 'Налог одной суммой, $', ph: 'Например, 100', mode: 'num', value: m.taxFlat }
      ],
      valid: v => optNum(v.goal) && optNum(v.taxFlat),
      save: v => { const x = monMake(finMonth); x.goal = numOrNull(v.goal); x.taxFlat = numOrNull(v.taxFlat); }
    });
  } else if (act === 'goalset') {
    const g = state.goal || {};
    formSheet({
      title: 'Цель накоплений',
      quiet: !!state.goal,
      fields: [
        { key: 'name', ph: 'На что копим', value: g.name },
        { key: 'amount', ph: 'Сколько нужно, $', mode: 'num', value: g.amount },
        { key: 'deadline', lab: 'К какому месяцу', mode: 'month', value: g.deadline }
      ],
      valid: v => !!v.name && pos(v.amount) && (v.deadline === '' || /^\d{4}-\d{2}$/.test(v.deadline)),
      save: v => { state.goal = { name: v.name, amount: parseNum(v.amount), deadline: v.deadline }; }
    });
  } else if (act === 'savesub') {
    saveSub = id === 'invest' ? 'invest' : (id === 'wealth' ? 'wealth' : 'savings');
    buzz('light');
    render();
  } else if (act === 'wjar') {
    const n = +id;
    const d = state.wealth.done;
    const idx = d.indexOf(n);
    if (idx >= 0) d.splice(idx, 1); else d.push(n);
    buzz('medium');
    save();
    render();
  } else if (act === 'wset') {
    const w = state.wealth;
    formSheet({
      title: '52 недели богатства',
      quiet: true,
      fields: [{ key: 'step', lab: 'Шаг (сумма 1-й недели)', mode: 'num', value: w.step }],
      chips: [{ key: 'cur', lab: 'Валюта', value: w.cur, items: [['$', '$'], ['BYN', 'BYN'], ['€', '€']] }],
      valid: v => pos(v.step),
      save: v => { w.step = parseNum(v.step); w.cur = v.cur; }
    });
  } else if (act === 'invadd') {
    investForm();
  } else if (act === 'savadd') {
    savingsMonthForm(null);
  } else if (act === 'rateset') {
    formSheet({
      title: 'Курс доллара',
      fields: [{ key: 'rate', lab: 'Сколько BYN за 1 $', ph: 'Например, 3', mode: 'num', value: state.rate }],
      valid: v => pos(v.rate),
      save: v => { state.rate = parseNum(v.rate); }
    });
  } else if (act === 'catnew') {
    catForm();
  } else if (act === 'cat') {
    if (id !== 'none') catForm(state.cats.find(c => c.id === id));
  } else if (act === 'lxadd') {
    extraForm();
  } else if (act === 'loanset') {
    formSheet({
      title: 'Параметры кредита',
      quiet: true,
      fields: [
        { key: 'balance', lab: 'Остаток долга сейчас, BYN', mode: 'num', value: L.balance || '' },
        { key: 'rate1', lab: 'Льготная ставка, %', mode: 'num', value: L.rate1 },
        { key: 'rate2', lab: 'Ставка после льготы, %', mode: 'num', value: L.rate2 },
        { key: 'graceEnd', lab: 'Последний месяц льготной ставки', mode: 'month', value: L.graceEnd },
        { key: 'deferEnd', lab: 'Последний месяц только процентов', mode: 'month', value: L.deferEnd },
        { key: 'pay1', lab: 'Платёж на льготе после отсрочки, BYN', mode: 'num', value: L.pay1 || '' },
        { key: 'pay2', lab: 'Платёж после льготного периода, BYN', mode: 'num', value: L.pay2 || '' },
        { key: 'endMonth', lab: 'Последний месяц кредита (необязательно)', mode: 'month', value: L.endMonth || '' }
      ],
      valid: v => parseNum(v.balance) >= 0 && parseNum(v.rate1) >= 0 && parseNum(v.rate2) >= 0 &&
        [v.graceEnd, v.deferEnd, v.endMonth].every(m => m === '' || /^\d{4}-\d{2}$/.test(m)) &&
        optNum(v.pay1) && optNum(v.pay2),
      save: v => {
        L.balance = parseNum(v.balance);
        L.rate1 = parseNum(v.rate1);
        L.rate2 = parseNum(v.rate2);
        L.graceEnd = v.graceEnd;
        L.deferEnd = v.deferEnd;
        L.pay1 = numOrNull(v.pay1) || 0;
        L.pay2 = numOrNull(v.pay2) || 0;
        L.endMonth = v.endMonth || '';
      }
    });
  } else if (act === 'edit') {
    const kind = id.slice(0, 3);
    const key = id.slice(4);
    const by = list => (list || []).find(x => x.id === key);
    if (kind === 'inc') incomeForm(finMonth, by(monGet(finMonth).items));
    else if (kind === 'inv') investForm(by(state.invest));
    else if (kind === 'acc') simpleForm(state.accounts, by(state.accounts), { edit: 'Изменить счёт', namePh: 'Название', amountPh: 'Сумма, $' });
    else if (kind === 'exp') simpleForm(state.expected, by(state.expected), { edit: 'Ожидаемые деньги', namePh: 'Название', amountPh: 'Сумма, $' });
    else if (kind === 'fix') simpleForm(state.fixed, by(state.fixed), { edit: 'Постоянный расход', namePh: 'Название', amountPh: 'Сумма в месяц, BYN', stop: true, cats: true });
    else if (kind === 'var') { const list = monMake(finMonth).costs; simpleForm(list, by(list), { edit: 'Изменить расход', namePh: 'На что', amountPh: 'Сумма, BYN', cats: true }); }
    else if (kind === 'sub') subForm(by(state.subs));
    else if (kind === 'pay') payForm(by(L.payments));
    else if (kind === 'ext') extraForm(by(L.extras));
    else if (kind === 'sav') savingsMonthForm(key);
  } else if (act === 'authOpen') {
    openAuthSheet('signin');
  } else if (act === 'authSignup') {
    openAuthSheet('signup');
  } else if (act === 'authOut') {
    authSignOut();
  } else if (act === 'cloudSyncNow') {
    cloudPull(false);
  } else if (act === 'syncConnect') {
    const el = $('syncCode');
    syncConnect(el ? el.value : '');
  } else if (act === 'syncPaste') {
    navigator.clipboard.readText().then(t => {
      const el = $('syncCode');
      if (el) el.value = t.trim();
      syncConnect(t);
    }, () => toast('Не удалось прочитать буфер обмена'));
  } else if (act === 'syncNow') {
    syncPull(false);
  } else if (act === 'syncOff') {
    ask('Отключить синхронизацию на этом устройстве? Данные останутся и здесь, и на Диске.', ok => {
      if (!ok) return;
      syncCfg = null;
      syncSaveCfg();
      render();
      toast('Синхронизация отключена');
    });
  } else if (act === 'exportCopy') {
    const data = JSON.stringify({ fin: state }, null, 2);
    navigator.clipboard.writeText(data).then(() => toast('Скопировано в буфер'), () => toast('Не удалось скопировать'));
  } else if (act === 'exportFile') {
    const blob = new Blob([JSON.stringify({ fin: state }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'money-backup-' + keyOf(new Date()) + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Файл сохранён');
  } else if (act === 'importOpen') {
    formSheet({
      title: 'Импорт данных (JSON)',
      ok: 'Импортировать',
      fields: [{ key: 'raw', lab: 'Вставь JSON из резервной копии или планировщика', mode: 'textarea', ph: '{ "months": { ... } }' }],
      valid: v => v.raw.length > 10,
      save: v => {
        try {
          importJsonText(v.raw);
          toast('Данные импортированы');
        } catch (e) {
          toast('Ошибка: ' + e.message);
        }
      }
    });
  } else if (act === 'seedReset') {
    ask('Заменить текущие данные на исходные из таблицы? Это действие нельзя отменить.', ok => {
      if (!ok) return;
      state = buildFromSeed(window.FIN_SEED);
      save();
      render();
      toast('Данные из таблицы загружены');
    });
  }
}

/* ---------- Рендер и события ---------- */
function render() {
  const pill = $('ratePill');
  if (pill) pill.textContent = '1 $ = ' + String(state.rate).replace('.', ',') + ' BYN';

  const topBtn = $('addTopBtn');
  if (topBtn) {
    topBtn.hidden = activeTab === 'data';
    topBtn.textContent = activeTab === 'loan' ? '+ Платёж' : '+ Добавить';
  }

  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.tab === activeTab);
  });

  const main = $('app-main');
  const map = { income: viewIncome, costs: viewCosts, savings: viewSavings, loan: viewLoan, data: viewData };
  main.innerHTML = (map[activeTab] || viewIncome)();
}

document.addEventListener('click', e => {
  const nav = e.target.closest('.nav-btn');
  if (nav) {
    activeTab = nav.dataset.tab;
    buzz('light');
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
    return;
  }
  const chip = e.target.closest('[data-chip]');
  if (chip) {
    const grp = chip.dataset.chip;
    formState[grp] = chip.dataset.val;
    chip.parentElement.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === chip));
    checkValid();
    return;
  }
  if (e.target.id === 'sheetClose' || e.target.id === 'sheetBackdrop') {
    closeSheet();
    return;
  }
  if (e.target.id === 'sheetSave' && formCfg) {
    const v = formValues();
    if (formCfg.valid && !formCfg.valid(v)) return;
    formCfg.save(v);
    save();
    closeSheet();
    render();
    buzz('medium');
    return;
  }
  if (e.target.id === 'sheetDel' && formCfg && formCfg.del) {
    ask('Удалить эту запись?', ok => {
      if (!ok) return;
      formCfg.del();
      save();
      closeSheet();
      render();
    });
    return;
  }
  const actEl = e.target.closest('[data-act]');
  if (actEl) {
    handleAct(actEl.dataset.act, actEl.dataset.id || '');
  }
});

document.addEventListener('input', e => {
  if (formCfg && e.target.closest('#sheet')) checkValid();
});

$('brandBtn').addEventListener('click', () => {
  activeTab = 'income';
  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
});
$('ratePill').addEventListener('click', () => handleAct('rateset'));
$('addTopBtn').addEventListener('click', openAdd);

/* ---------- Старт ---------- */
load();
render();
if (typeof authStart === 'function') authStart();
syncStart();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
