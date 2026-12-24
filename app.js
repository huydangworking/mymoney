(() => {
'use strict';

/* ====================== Tiện ích ====================== */
const KEY = 'mymoney_data_v1';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sum = (a, f) => { let s = 0; for (const x of a) s += f(x); return s; };
const fmtNum = n => String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const money = v => (v < 0 ? '-' : '') + fmtNum(v) + 'đ';
const sg = (v, sign) => (v > 0 ? sign : '') + money(v); // chỉ thêm dấu khi có số tiền
const short = v => {
  const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toFixed(1).replace('.', ',') + 'tr';
  if (a >= 1e3) return Math.round(v / 1e3) + 'k';
  return String(v);
};
const digits = s => String(s || '').replace(/\D/g, '');
const numD = s => +digits(s).slice(0, 12); // số tiền tối đa 12 chữ số

/* Ngày lưu dạng số ngày kể từ 1/1/1970 (UTC) để không lệch múi giờ. */
const DAY = 86400000;
const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const dayOf = (y, m, d) => Math.floor(Date.UTC(y, m - 1, d) / DAY);
const parts = day => { const d = new Date(day * DAY); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
const today = () => { const n = new Date(); return dayOf(n.getFullYear(), n.getMonth() + 1, n.getDate()); };
const dayFromMs = ms => { const n = new Date(ms); return dayOf(n.getFullYear(), n.getMonth() + 1, n.getDate()); };
const dow = day => new Date(day * DAY).getUTCDay();
const fmtDate = day => { const p = parts(day); return `${p.d}/${p.m}/${p.y}`; };
const dt = day => `<span class="nw">${fmtDate(day)}</span>`; // ngày không bị gãy dòng
const pad = n => String(n).padStart(2, '0');
const isoOf = day => { const p = parts(day); return `${p.y}-${pad(p.m)}-${pad(p.d)}`; };
const fromIso = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''), d = m ? dayOf(+m[1], +m[2], +m[3]) : null; return d != null && d >= 0 && d <= DMAX ? d : null; };
const addMonths = (day, n) => {
  const p = parts(day), t = p.y * 12 + (p.m - 1) + n;
  const y = Math.floor(t / 12), m = t % 12 + 1;
  return dayOf(y, m, Math.min(p.d, new Date(Date.UTC(y, m, 0)).getUTCDate()));
};
const monthStart = day => { const p = parts(day); return dayOf(p.y, p.m, 1); };
const monthEnd = day => addMonths(monthStart(day), 1) - 1;
const yearStart = day => dayOf(parts(day).y, 1, 1);
const yearEnd = day => dayOf(parts(day).y + 1, 1, 1) - 1;
const weekStart = day => day - ((dow(day) + 6) % 7);
const ymKey = day => { const p = parts(day); return p.y * 100 + p.m; };
const nextK = k => (k % 100 === 12 ? (Math.floor(k / 100) + 1) * 100 + 1 : k + 1);
const fmtYM = k => `${k % 100}/${Math.floor(k / 100)}`;
const dueLabel = day => {
  const d = day - today();
  return d === 0 ? 'Hôm nay' : d > 0 ? `Còn ${d} ngày` : `Quá hạn ${-d} ngày`;
};
const dayLabel = day => {
  const t = today();
  if (day === t) return 'Hôm nay';
  if (day === t - 1) return 'Hôm qua';
  const p = parts(day);
  return `${WD[dow(day)]}, ${p.d}/${p.m}` + (p.y !== parts(t).y ? `/${p.y}` : '');
};
const monthsBetween = (a, b) => { const p = parts(a), q = parts(b); return (q.y - p.y) * 12 + (q.m - p.m) - (q.d < p.d ? 1 : 0); };

const DMAX = Math.floor(Date.UTC(2200, 11, 31) / DAY); // ngày lớn nhất chấp nhận (31/12/2200)
const MAXNOTE = 200;
let toastTimer;
/* Thông báo nhỏ; có thể kèm nút (VD "Hoàn tác"). */
function toast(msg, act) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show'); t.classList.toggle('act', !!act);
  if (act) {
    const b = document.createElement('button'); b.className = 'tact'; b.textContent = act.label;
    b.onclick = () => { clearTimeout(toastTimer); t.classList.remove('show', 'act'); act.fn(); };
    t.appendChild(b);
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show', 'act'), act ? 6500 : 2600);
}
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase();

/* ====================== Dữ liệu ====================== */
const CHAR = 'Từ thiện';
const DEFAULT_CATS = ['Đầu tư', 'Sinh hoạt', 'Sức khỏe', 'Tiêu sản', 'Công việc', 'Đi chơi', CHAR, 'Khác'];
const empty = () => ({ ver: 2, nextId: 1, accounts: [], debts: [], ins: [], txns: [], subs: [], incomes: [], budgets: {}, adjLog: [], cats: [], notes: {}, last: {}, charity: { pct: 0, min: 0, fc: false, ref: 0, basis: 'income', accs: [] }, hiddenCats: [], hideQuick: [], meta: { created: Date.now() } });

/* Nâng cấp dữ liệu từ bản cũ: "đã trả" nay được suy ra từ các khoản trả (giao dịch DEBT_PAY). */
function migrate(o) {
  if (!o.ver || o.ver < 2) {
    o.txns = o.txns || []; o.nextId = o.nextId || 1;
    (o.ins || []).forEach(i => {
      if (i.paid && !o.txns.some(t => t.insId === i.id)) {
        o.txns.push({ id: o.nextId++, type: 'DEBT_PAY', amount: i.amount, accId: null, toAccId: null, cat: 'Trả nợ', note: '', day: i.paidDay || i.day, insId: i.id, created: Date.now() });
      }
      delete i.paid; delete i.paidDay; delete i.accId;
    });
    delete o.funds; o.ver = 2;
  }
  const r = Object.assign(empty(), o);
  ['accounts', 'debts', 'ins', 'txns', 'subs', 'incomes', 'adjLog', 'cats'].forEach(k => { if (!Array.isArray(r[k])) r[k] = []; });
  ['budgets', 'notes', 'last', 'meta'].forEach(k => { if (!r[k] || typeof r[k] !== 'object' || Array.isArray(r[k])) r[k] = {}; });
  if (!r.meta.created) r.meta.created = Date.now();
  ['accounts', 'debts', 'ins', 'txns', 'subs', 'incomes', 'adjLog'].forEach(k => { r[k] = r[k].filter(x => x && typeof x === 'object' && !Array.isArray(x)); });
  const nm = (v, lo, hi) => { v = +v; return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : 0; }, dy = v => Math.floor(nm(v, 0, DMAX));
  r.accounts.forEach(a => { a.balance = nm(a.balance, -1e13, 1e13); });
  r.ins.forEach(i => { i.day = dy(i.day); i.amount = nm(i.amount, 0, 1e12); });
  r.txns.forEach(t => { t.day = dy(t.day); t.amount = nm(t.amount, 0, 1e12); if (typeof t.note === 'string') t.note = t.note.slice(0, MAXNOTE); });
  [r.subs, r.incomes].forEach(a => a.forEach(x => { x.nextDay = dy(x.nextDay); x.amount = nm(x.amount, 0, 1e12); x.period = Math.round(nm(x.period, 0, 120)); }));
  const ch = r.charity, pc = ch && +ch.pct, mn = ch && +ch.min, rf = ch && +ch.ref;
  r.charity = { pct: pc > 0 && isFinite(pc) ? Math.min(100, Math.round(pc * 10) / 10) : 0, min: mn > 0 && isFinite(mn) ? Math.min(1e12, Math.round(mn)) : 0, fc: !!(ch && ch.fc), ref: rf > 0 && isFinite(rf) ? Math.min(1e12, Math.round(rf)) : 0,
    basis: ch && ch.basis === 'balance' ? 'balance' : 'income',
    accs: [...new Set(((ch && Array.isArray(ch.accs)) ? ch.accs : []).filter(id => r.accounts.some(a => a && a.id === id)))] };
  r.cats = [...new Set(r.cats.filter(c => typeof c === 'string').map(c => c.replace(/\s+/g, ' ').trim().slice(0, 24)))]
    .filter(c => c && !DEFAULT_CATS.some(d => norm(d) === norm(c))); // danh mục tự tạo không trùng tên danh mục có sẵn
  ['hiddenCats', 'hideQuick'].forEach(k => { r[k] = Array.isArray(r[k]) ? r[k].filter(x => typeof x === 'string') : []; });
  r.hiddenCats = r.hiddenCats.filter(c => c !== 'Khác');
  let mx = 0;
  [r.accounts, r.debts, r.ins, r.txns, r.subs, r.incomes, r.adjLog].forEach(a => a.forEach(x => { if (x && x.id > mx) mx = x.id; }));
  if (!(r.nextId > mx)) r.nextId = mx + 1;
  return r;
}
/* Kiểm tra file sao lưu trước khi nạp. Trả về chuỗi lỗi hoặc ''. */
function validateData(d) {
  const num = v => typeof v === 'number' && isFinite(v);
  if (!d || typeof d !== 'object' || Array.isArray(d)) return 'File không đúng định dạng sao lưu';
  for (const k of ['accounts', 'debts', 'ins', 'txns']) if (!Array.isArray(d[k])) return `File không đúng định dạng sao lưu (thiếu "${k}")`;
  if (!d.accounts.every(a => a && num(a.id) && num(a.balance))) return 'File lỗi: dữ liệu tài khoản không hợp lệ';
  if (!d.debts.every(a => a && num(a.id))) return 'File lỗi: dữ liệu khoản nợ không hợp lệ';
  if (!d.ins.every(a => a && num(a.id) && num(a.debtId) && num(a.day) && num(a.amount))) return 'File lỗi: dữ liệu các kỳ nợ không hợp lệ';
  if (!d.txns.every(a => a && num(a.id) && num(a.amount) && num(a.day) && typeof a.type === 'string')) return 'File lỗi: dữ liệu giao dịch không hợp lệ';
  const inR = v => v >= 0 && v <= DMAX;
  if (!d.ins.every(a => inR(a.day)) || !d.txns.every(a => inR(a.day))) return 'File lỗi: có ngày nằm ngoài khoảng hợp lý (1970–2200)';
  if (d.subs != null && !(Array.isArray(d.subs) && d.subs.every(a => a && num(a.id) && num(a.amount) && num(a.nextDay)))) return 'File lỗi: dữ liệu gia hạn không hợp lệ';
  return '';
}
function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { /* bị chặn lưu trữ */ }
  if (raw) {
    try { return migrate(JSON.parse(raw)); }
    catch (e) {
      try { localStorage.setItem(KEY + '_corrupt_' + Date.now(), raw); } catch (_) { /* bỏ qua */ }
      setTimeout(() => toast('Dữ liệu cũ bị lỗi, đã giữ bản sao dự phòng trong bộ nhớ trình duyệt.'), 500);
    }
  }
  return empty();
}
try { localStorage.removeItem('mymoney_settings_v1'); } catch (e) { /* bỏ qua */ }
let S = load();
let rev = 0; // tăng sau mỗi thay đổi để làm mới bộ nhớ đệm
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast('Không lưu được dữ liệu: ' + e.message); }
}
function commit(fn) { rev++; if (fn) fn(); save(); render(); }
const nid = () => S.nextId++;
const acc = id => S.accounts.find(a => a.id === id);
const debtName = id => (S.debts.find(d => d.id === id) || {}).name || 'Nợ';

/* "Đã trả" của mỗi kỳ = tổng các khoản trả gắn với kỳ đó (bộ nhớ đệm theo rev). */
let payMemo = { rev: -1, map: new Map() };
function payMap() {
  if (payMemo.rev !== rev) {
    const m = new Map();
    for (const t of S.txns) {
      if (t.type === 'DEBT_PAY' && t.insId != null) { const e = m.get(t.insId); if (e) e.push(t); else m.set(t.insId, [t]); }
    }
    payMemo = { rev, map: m };
  }
  return payMemo.map;
}
const paysOf = i => payMap().get(i.id) || [];
const paidAmt = i => sum(paysOf(i), t => t.amount);
const remOf = i => Math.max(0, i.amount - paidAmt(i));

/* ====================== Tính toán ====================== */
const unpaidIns = () => S.ins.filter(i => remOf(i) > 0);
const totalMoney = () => sum(S.accounts.filter(a => a.include), a => a.balance);
const totalRem = () => sum(unpaidIns(), remOf);
function nextDue() {
  const u = unpaidIns(); if (!u.length) return null;
  let day = Infinity; for (const i of u) if (i.day < day) day = i.day;
  const items = u.filter(i => i.day === day);
  return { day, total: sum(items, remOf), items };
}
function freeDay() { const u = unpaidIns(); return u.length ? Math.max(...u.map(i => i.day)) : null; }
function shortfall(m) {
  const by = new Map(), fd = freeDay();
  unpaidIns().forEach(i => by.set(i.day, (by.get(i.day) || 0) + remOf(i)));
  subOccurrences(Math.max(fd || 0, today() + 365)).forEach(o => by.set(o.day, (by.get(o.day) || 0) + o.amount));
  let cum = 0;
  for (const day of [...by.keys()].sort((a, b) => a - b)) {
    cum += by.get(day);
    if (cum > m) return { day, cum, short: cum - m };
  }
  return null;
}
/* Các lần gia hạn từ nay đến mốc `until`. period = 0: chỉ một lần. Lần quá hạn (chưa bấm "Gia hạn") vẫn tính 1 lần. */
function subOccurrences(until) {
  const t = today(), out = [];
  for (const s of S.subs) {
    const per = s.period || 0;
    for (let k = 0; k < 240; k++) {
      const d = per ? addMonths(s.nextDay, k * per) : s.nextDay;
      if (d > until) break;
      if (k === 0 || d >= t) out.push({ day: d, amount: s.amount, name: s.name, id: s.id });
      if (!per) break;
    }
  }
  return out;
}
/* Ngày gia hạn kế tiếp sau khi đã gia hạn vào ngày `paid` (null nếu là khoản một lần). */
function nextRenewal(s, paid) {
  if (!s.period) return null;
  let k = 1, d = addMonths(s.nextDay, s.period);
  while (d <= paid && k < 600) { k++; d = addMonths(s.nextDay, k * s.period); }
  return d;
}
const perLabel = p => (!p ? 'một lần' : p === 12 ? 'mỗi năm' : p === 1 ? 'mỗi tháng' : `mỗi ${p} tháng`);
/* Thu nhập dự kiến (chỉ các lần từ hôm nay trở đi). */
function incomeOccurrences(until) {
  const t = today(), out = [];
  for (const s of S.incomes) {
    const per = s.period || 0;
    for (let k = 0; k < 240; k++) {
      const d = per ? addMonths(s.nextDay, k * per) : s.nextDay;
      if (d > until) break;
      if (d >= t) out.push({ day: d, amount: s.amount, name: s.name });
      if (!per) break;
    }
  }
  return out;
}
/* Dòng tiền theo tháng (mặc định không có thu nhập mới; bật công tắc để cộng thu nhập dự kiến) và tổng hợp "sau X tháng". */
function cashflow(x) {
  const m = totalMoney(), t0 = today(), useInc = !!S.meta.fcInc && S.incomes.length > 0;
  const cutoff = addMonths(monthStart(t0), x + 1) - 1; // hết tháng (tháng hiện tại + x)
  const ins = unpaidIns();
  const lastDebt = ins.length ? Math.max(...ins.map(i => i.day)) : 0;
  const end = Math.max(lastDebt, cutoff);
  const chaOn = !!S.charity.fc && (S.charity.pct > 0 || S.charity.min > 0), curK = ymKey(t0);
  const items = [...ins.map(i => ({ day: i.day, amount: remOf(i), kind: 'debt' })), ...subOccurrences(end).map(s => ({ day: s.day, amount: s.amount, kind: 'sub' })),
    ...(useInc ? incomeOccurrences(end).map(s => ({ day: s.day, amount: s.amount, kind: 'inc' })) : [])];
  const by = new Map();
  let startK = ymKey(t0);
  items.forEach(it => {
    const k = ymKey(it.day); if (k < startK) startK = k;
    const e = by.get(k) || { debt: 0, sub: 0, inc: 0 }; e[it.kind] += it.amount; by.set(k, e);
  });
  const cutK = ymKey(cutoff), endK = ymKey(end);
  const rows = []; let cum = 0, cumInc = 0;
  for (let k = startK; k <= endK; k = nextK(k)) {
    const e = by.get(k) || { debt: 0, sub: 0, inc: 0 };
    const cha = !chaOn || k < curK ? 0 : k === curK ? Math.max(0, charityTarget(k).t - charityGiven(k)) : charityTarget(k).t; // từ thiện dự kiến
    cum += e.debt + e.sub + cha; cumInc += e.inc;
    rows.push({ k, debt: e.debt, sub: e.sub, cha, inc: e.inc, due: e.debt + e.sub + cha, left: m - cum + cumInc, inRange: k <= cutK });
  }
  const inR = rows.filter(r => r.inRange);
  const dueDebt = sum(inR, r => r.debt), dueSub = sum(inR, r => r.sub), dueCha = sum(inR, r => r.cha), total = dueDebt + dueSub + dueCha, inc = sum(inR, r => r.inc);
  return { m, cutoff, cutK, rows, dueDebt, dueSub, dueCha, total, inc, useInc, after: m - total + inc, debtLeft: sum(rows.filter(r => !r.inRange), r => r.debt), lastRow: rows.find(r => r.k === cutK) };
}
function byDebtStats() {
  return S.debts.map(d => {
    const list = S.ins.filter(i => i.debtId === d.id);
    const sched = sum(list, i => i.amount), paid = sum(list, i => Math.min(i.amount, paidAmt(i)));
    return { d, list, sched, paid, rem: sum(list, remOf) };
  });
}

/* ====================== Thao tác dữ liệu ====================== */
const adjust = (id, delta) => { const a = acc(id); if (a) a.balance += delta; };
function applyTxn(t, sign) {
  const a = t.amount * sign;
  if (t.type === 'INCOME') adjust(t.accId, a);
  else if (t.type === 'EXPENSE' || t.type === 'DEBT_PAY') adjust(t.accId, -a);
  else if (t.type === 'TRANSFER') { adjust(t.accId, -a); adjust(t.toAccId, a); }
}
function saveAccount(a) {
  if (!a.id) { a.id = nid(); S.accounts.push(a); } else Object.assign(acc(a.id), a);
  commit();
}
/* Sinh các kỳ trả hằng tháng, nối tiếp theo từng đợt: [{n: số kỳ, amt: số tiền}]. */
function addPhases(debtId, startDay, phases) {
  let k = 0;
  for (const { n, amt } of phases) {
    for (let j = 0; j < n; j++, k++) {
      if (k >= 240) return;
      const day = addMonths(startDay, k);
      const old = S.ins.find(x => x.debtId === debtId && x.day === day);
      if (!old) S.ins.push({ id: nid(), debtId, day, amount: amt });
      else if (paidAmt(old) === 0) old.amount = amt;
    }
  }
}
function saveDebt(existing, name, startDay, phases) {
  commit(() => {
    let d = existing && S.debts.find(x => x.id === existing.id);
    if (!d) { d = { id: nid(), name }; S.debts.push(d); } else d.name = name;
    addPhases(d.id, startDay, phases);
  });
}
function deleteDebt(id) {
  commit(() => {
    const ids = new Set(S.ins.filter(i => i.debtId === id).map(i => i.id));
    // Hoàn lại tiền các khoản đã trả của khoản nợ này để số dư không bị lệch.
    const mine = t => t.type === 'DEBT_PAY' && (ids.has(t.insId) || t.debtId === id);
    S.txns.filter(mine).forEach(t => applyTxn(t, -1));
    S.txns = S.txns.filter(t => !mine(t));
    S.ins = S.ins.filter(i => i.debtId !== id);
    S.debts = S.debts.filter(d => d.id !== id);
    S.adjLog = S.adjLog.filter(e => e.debtId !== id);
  });
}
function payItems(list, accId, day) {
  const before = nextDue();
  commit(() => {
    for (const { ins, amount } of list) {
      if (amount <= 0) continue;
      if (accId != null) adjust(accId, -amount);
      S.txns.push({ id: nid(), type: 'DEBT_PAY', amount, accId, toAccId: null, cat: 'Trả nợ', note: `${debtName(ins.debtId)} • kỳ ${fmtDate(ins.day)}`, day, insId: ins.id, created: Date.now() });
    }
    const a = nextDue();
    if (a && (!before || a.day !== before.day)) ui.open.add('d' + a.day);
  });
}
function undoPayment(txnId) {
  const t = S.txns.find(x => x.id === txnId); if (!t) return;
  commit(() => { applyTxn(t, -1); S.txns = S.txns.filter(x => x !== t); });
}
/* Điều chỉnh nhiều kỳ liên tiếp của một khoản nợ. Trả về bản xem trước {rows:[{ins,from,to}], total, err}.
   c = {mode: add|sub|set, x, per: total|each, strat: even|last|first, startId, n} */
function planAdjust(d, c) {
  const ed = S.ins.filter(i => i.debtId === d.id && remOf(i) > 0).sort((a, b) => a.day - b.day);
  const out = { rows: [], total: 0, err: '', ed, m: 0 };
  if (!ed.length) { out.err = 'Khoản nợ này không còn kỳ nào để điều chỉnh.'; return out; }
  const x = +c.x || 0; if (!(x > 0)) return out;
  let idx = ed.findIndex(i => i.id === c.startId); if (idx < 0) idx = 0;
  const m = Math.max(1, Math.min(+c.n || 1, ed.length - idx)); out.m = m;
  const sel = ed.slice(idx, idx + m);
  const share = k => (c.per === 'each' ? x : Math.floor(x / sel.length) + (k === 0 ? x % sel.length : 0));
  const to = new Map();
  if (c.mode === 'add') sel.forEach((i, k) => to.set(i, i.amount + share(k)));
  else if (c.mode === 'set') {
    sel.forEach(i => { if (x < paidAmt(i)) out.err = `Kỳ ${fmtDate(i.day)} đã trả ${money(paidAmt(i))}, không đặt thấp hơn được.`; to.set(i, x); });
  } else {
    let left = 0;
    const cut = (i, want) => { const r = Math.min(want, i.amount - paidAmt(i)); to.set(i, i.amount - r); return want - r; };
    if (c.strat === 'last') { left = x; for (let k = ed.length - 1; k >= 0 && left > 0; k--) left = cut(ed[k], left); }
    else if (c.strat === 'first') { left = x; for (let k = idx; k < ed.length && left > 0; k++) left = cut(ed[k], left); }
    else sel.forEach((i, k) => { left += cut(i, share(k)); });
    if (left > 0) out.err = `Số tiền giảm vượt mức có thể giảm (dư ${money(left)}). Hãy giảm số tiền hoặc chọn thêm kỳ.`;
  }
  to.forEach((v, i) => { if (v !== i.amount) out.rows.push({ ins: i, from: i.amount, to: v }); });
  out.rows.sort((a, b) => a.ins.day - b.ins.day);
  out.total = sum(out.rows, r => Math.abs(r.to - r.from));
  return out;
}
function logAdj(entry) { S.adjLog.unshift(Object.assign({ id: nid(), ts: Date.now() }, entry)); if (S.adjLog.length > 60) S.adjLog.length = 60; }
function applyAdjust(d, plan, accId, kind) {
  commit(() => {
    const rows = plan.rows.map(r => ({ id: r.ins.id, day: r.ins.day, from: r.from, to: r.to }));
    plan.rows.forEach(r => { r.ins.amount = r.to; });
    S.ins = S.ins.filter(i => !(i.debtId === d.id && i.amount === 0 && paidAmt(i) === 0));
    let txnId = null;
    if (accId != null && plan.total > 0) {
      const t = { id: nid(), type: 'DEBT_PAY', amount: plan.total, accId, toAccId: null, cat: 'Trả nợ', note: `${d.name} • thanh toán trước, giảm nợ`, day: today(), insId: null, debtId: d.id, created: Date.now() };
      S.txns.push(t); applyTxn(t, 1); txnId = t.id;
    }
    logAdj({ debtId: d.id, debtName: d.name, kind, total: plan.total, rows, txnId });
  });
}
/* Hoàn tác một lần điều chỉnh: chỉ khi các kỳ liên quan chưa bị sửa tiếp. */
function adjProblem(e) {
  for (const r of e.rows) {
    const cur = S.ins.find(i => i.id === r.id);
    if (r.to === 0) { if (cur) return `Kỳ ${fmtDate(r.day)} đã được tạo lại sau lần điều chỉnh này.`; continue; }
    if (!cur) return `Kỳ ${fmtDate(r.day)} đã bị xóa sau lần điều chỉnh này.`;
    if (cur.amount !== r.to) return `Kỳ ${fmtDate(r.day)} đã được sửa lại sau lần điều chỉnh này.`;
    if (r.from < paidAmt(cur)) return `Kỳ ${fmtDate(r.day)} đã trả nhiều hơn số tiền cũ nên không thể trả về.`;
  }
  return '';
}
function undoAdj(e) {
  commit(() => {
    for (const r of e.rows) {
      const cur = S.ins.find(i => i.id === r.id);
      if (r.to === 0) S.ins.push({ id: r.id, debtId: e.debtId, day: r.day, amount: r.from });
      else if (r.from === 0) S.ins = S.ins.filter(i => i !== cur);
      else cur.amount = r.from;
    }
    const t = e.txnId && S.txns.find(x => x.id === e.txnId);
    if (t) { applyTxn(t, -1); S.txns = S.txns.filter(x => x !== t); }
    if (e.newDebtId != null && !S.ins.some(i => i.debtId === e.newDebtId)) S.debts = S.debts.filter(d => d.id !== e.newDebtId);
    S.adjLog = S.adjLog.filter(x => x !== e);
  });
}
/* Mua trả góp: chia số tiền vào các kỳ liên tiếp (kỳ chưa có thì tạo mới). */
function planBuy(v) {
  const d = v.debt === 'new' ? null : S.debts.find(x => x.id === v.debt), start = fromIso(v.start), n = Math.max(1, Math.min(+v.n || 1, 60)), x = +v.amount || 0, rows = [];
  if (!(x > 0) || start == null) return rows;
  for (let k = 0; k < n; k++) {
    const day = addMonths(start, k), share = Math.floor(x / n) + (k === 0 ? x % n : 0);
    const ins = d ? S.ins.find(i => i.debtId === d.id && i.day === day && remOf(i) > 0) : null;
    rows.push({ ins, day, from: ins ? ins.amount : 0, to: (ins ? ins.amount : 0) + share });
  }
  return rows;
}
function applyBuy(v, rows) {
  commit(() => {
    let d, newDebtId = null;
    if (v.debt === 'new') { d = { id: nid(), name: v.newName.trim() }; S.debts.push(d); newDebtId = d.id; } else d = S.debts.find(x => x.id === v.debt);
    const lr = [];
    rows.forEach(r => {
      if (r.ins) { r.ins.amount = r.to; lr.push({ id: r.ins.id, day: r.day, from: r.from, to: r.to }); }
      else { const i = { id: nid(), debtId: d.id, day: r.day, amount: r.to }; S.ins.push(i); lr.push({ id: i.id, day: r.day, from: 0, to: r.to }); }
    });
    let txnId = null;
    if (v.rec) {
      const t = { id: nid(), type: 'EXPENSE', amount: +v.amount, accId: null, toAccId: null, cat: v.cat, note: v.note.trim().slice(0, MAXNOTE) || 'Mua trả góp', day: today(), insId: null, viaDebt: d.id, created: Date.now() };
      S.txns.push(t); txnId = t.id; S.last.EXPENSE = v.cat;
    }
    logAdj({ debtId: d.id, debtName: d.name, kind: 'buy', total: +v.amount, rows: lr, txnId, newDebtId });
  });
}
/* Các kỳ sau của cùng khoản nợ (chưa trả đồng nào) tính từ ngày cũ của kỳ đang sửa. */
const laterOf = ins => S.ins.filter(x => x !== ins && x.debtId === ins.debtId && x.day > ins.day && paidAmt(x) === 0).sort((p, q) => p.day - q.day);
/* Dời ngày của các kỳ sau: cùng số tháng đã dời ở kỳ này, và cùng "ngày trong tháng" với ngày mới (ngày 31 gặp tháng ngắn thì lùi về cuối tháng). */
function shiftedDay(x, oldDay, newDay) {
  const o = parts(oldDay), n = parts(newDay), shift = (n.y * 12 + n.m) - (o.y * 12 + o.m);
  const t = addMonths(monthStart(x.day), shift);
  return t + Math.min(n.d, parts(monthEnd(t)).d) - 1;
}
function saveIns(ins, { amount, day, later, laterDay }) {
  const oldDay = ins.day, oldAmount = ins.amount, list = (later || laterDay) ? laterOf(ins) : [];
  const snap = list.map(x => ({ x, day: x.day, amount: x.amount }));
  commit(() => {
    ins.amount = amount; ins.day = day;
    list.forEach(x => { if (later) x.amount = amount; if (laterDay && day !== oldDay) x.day = shiftedDay(x, oldDay, day); });
  });
  const moved = laterDay && day !== oldDay ? list.length : 0;
  if (moved || (later && list.length)) {
    const parts2 = [];
    if (moved) parts2.push(`đã dời ${moved} kỳ sau sang ngày ${parts(day).d} hằng tháng`);
    if (later && list.length) parts2.push(`đã đổi số tiền ${list.length} kỳ sau`);
    toast(parts2.join(', ').replace(/^./, c => c.toUpperCase()), { label: 'Hoàn tác', fn: () => commit(() => { ins.day = oldDay; ins.amount = oldAmount; snap.forEach(r => { r.x.day = r.day; r.x.amount = r.amount; }); }) });
  }
}
function saveTxn(old, t, keepLast) {
  commit(() => {
    if (old) { applyTxn(old, -1); Object.assign(old, t); t = old; }
    else { t.id = nid(); t.created = Date.now(); S.txns.push(t); }
    applyTxn(t, 1);
    if (t.type !== 'TRANSFER' && !keepLast) S.last[t.type] = t.cat;
  });
}
function deleteTxn(t) { commit(() => { applyTxn(t, -1); S.txns = S.txns.filter(x => x !== t); }); }
function saveSub(s) {
  commit(() => { if (!s.id) { s.id = nid(); S.subs.push(s); } else Object.assign(S.subs.find(x => x.id === s.id), s); });
}
/* Ghi nhận đã gia hạn: tùy chọn trừ tiền tài khoản (ghi thành khoản chi), rồi dời sang kỳ sau hoặc xóa nếu chỉ một lần. */
function renewSub(s, { amount, day, accId, cat }) {
  commit(() => {
    if (accId != null && amount > 0) {
      const t = { id: nid(), type: 'EXPENSE', amount, accId, toAccId: null, cat, note: `Gia hạn ${s.name}`, day, insId: null, created: Date.now() };
      S.txns.push(t); applyTxn(t, 1);
    }
    const n = nextRenewal(s, day);
    if (n == null) S.subs = S.subs.filter(x => x !== s); else { s.nextDay = n; s.bought = true; }
  });
}
function setNote(day, text) {
  text = (text || '').trim().slice(0, 1000);
  if (text) S.notes[day] = text; else delete S.notes[day];
  save();
}
const allCatsFull = () => [...DEFAULT_CATS.slice(0, -1), ...S.cats, 'Khác'];
const allCats = () => allCatsFull().filter(c => c === 'Khác' || !S.hiddenCats.includes(c)); // danh mục đang hiển thị
const withCur = (list, cur) => (!cur || list.includes(cur) ? list : [...list.filter(c => c !== 'Khác'), cur, 'Khác']); // luôn giữ danh mục hiện có của giao dịch đang sửa

/* ====================== Bottom sheet ====================== */
const sheets = [];
let pendingBack = 0, pendingPush = 0, lastClose = 0;
/* Khi có hộp thoại: nền phía sau (và các hộp thoại bên dưới) bị "vô hiệu" để phím Enter/Space/Tab không bấm nhầm nút phía sau. */
function syncInert() {
  const on = sheets.length > 0;
  ['#nav', '#view'].forEach(q => { const e = $(q); if (e) e.inert = on; });
  sheets.forEach((r, i) => { r.el.inert = i < sheets.length - 1; });
}
function sheet({ title, body = '', actions = [], onMount }) {
  const el = document.createElement('div');
  el.className = 'scrim';
  el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="grab"></div><div class="shead"><h2>${esc(title)}</h2><button class="x" data-x aria-label="Đóng">✕</button></div><div class="sbody">${body}</div>${actions.length ? '<div class="sfoot"></div>' : ''}</div>`;
  const rec = { el, closed: false };
  rec.close = fromPop => {
    if (rec.closed) return;
    rec.closed = true; lastClose = Date.now(); el.remove(); closeDp();
    if (rec.onClose) rec.onClose();
    const i = sheets.indexOf(rec); if (i >= 0) sheets.splice(i, 1);
    document.documentElement.classList.toggle('lock', sheets.length > 0);
    syncInert();
    if (rec.opener && rec.opener.isConnected && !sheets.length) { try { rec.opener.focus({ preventScroll: true }); } catch (_) { /* bỏ qua */ } }
    else if (sheets.length) { const t = sheets[sheets.length - 1].el, f = $('input:not([type=hidden]),select,textarea,.dpbtn,.btn.primary', t) ; if (f && !t.contains(document.activeElement)) f.focus({ preventScroll: true }); }
    if (!fromPop) { if (pendingPush > 0) pendingPush--; else { pendingBack++; history.back(); } }
  };
  let downOnScrim = false;
  el.addEventListener('pointerdown', e => { downOnScrim = e.target === el; });
  el.addEventListener('click', e => { if (downOnScrim && e.target === el) rec.close(); });
  $('[data-x]', el).onclick = () => rec.close();
  const foot = $('.sfoot', el);
  actions.forEach(a => {
    const b = document.createElement('button');
    b.className = 'btn ' + (a.kind || 'ghost'); b.textContent = a.label;
    b.onclick = () => {
      if (b.disabled || rec.closed) return;
      const r = a.fn ? a.fn(el, rec) : undefined;
      if (r !== false) rec.close();
    };
    foot.appendChild(b); a.btn = b;
  });
  rec.acts = actions;
  document.body.appendChild(el);
  sheets.push(rec);
  if (pendingBack > 0) pendingPush++; else history.pushState({ sheet: 1 }, ''); // đang chờ lùi lịch sử: chưa thêm mục mới kẻo lệch
  document.documentElement.classList.add('lock');
  rec.opener = document.activeElement;
  syncInert();
  if (onMount) onMount(el, rec);
  if (!el.contains(document.activeElement)) { const f = $('.sbody input:not([type=hidden]):not([type=checkbox]):not([type=radio]),.sbody textarea', el), t = f || $('.sheet', el); if (!f) t.tabIndex = -1; t.focus({ preventScroll: true }); } // focus vào hộp thoại, không để ở nút phía sau
  return rec;
}
window.addEventListener('popstate', () => {
  if (pendingBack > 0) { // lần lùi do app tự gọi: xong hết thì mới bù các mục lịch sử của hộp thoại mở trong lúc chờ
    pendingBack--;
    if (pendingBack === 0) while (pendingPush > 0) { pendingPush--; history.pushState({ sheet: 1 }, ''); }
    return;
  }
  const top = sheets[sheets.length - 1]; if (top) top.close(true);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheets.length) sheets[sheets.length - 1].close(); });
/* Phím tắt cho máy tính: 1-4 chuyển trang, N thêm giao dịch, / tìm giao dịch. Không chạy khi đang gõ chữ hoặc đang mở hộp thoại. */
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || sheets.length) return;
  const el = e.target; if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
  const tabs = ['dash', 'debt', 'txn', 'fc'], i = '1234'.indexOf(e.key);
  if (i >= 0 && e.key.length === 1) { e.preventDefault(); const b = document.querySelector(`#nav [data-tab=${tabs[i]}]`); if (b) b.click(); }
  else if (e.key === 'n' || e.key === 'N') { e.preventDefault(); txnDialog(null, ui.tab === 'txn' && ui.range === 'day' ? ui.anchor : undefined); }
  else if (e.key === '/') { e.preventDefault(); if (ui.search && ui.tab === 'txn') { const q = document.getElementById('qBox'); if (q) { q.focus(); q.select(); } } else document.querySelector('[data-act=gsearch]').click(); }
});
const cancel = { label: 'Hủy', kind: 'ghost' };
function confirmDlg(title, text, label, fn) {
  sheet({ title, body: `<p>${esc(text)}</p>`, actions: [cancel, { label, kind: 'danger', fn }] });
}

/* Ô nhập tiền: tự thêm dấu chấm ngăn cách hàng nghìn, giữ nguyên vị trí con trỏ. */
document.addEventListener('input', e => {
  const t = e.target;
  if (!t.matches || !t.matches('[data-money]')) return;
  const pos = t.selectionStart ?? t.value.length;
  const after = digits(t.value.slice(pos)).length;
  const d = digits(t.value).replace(/^0+(?=\d)/, '').slice(0, 12);
  const f = d.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (t.value !== f) {
    t.value = f;
    let p = f.length, c = 0;
    while (p > 0 && c < after) { p--; if (/\d/.test(f[p])) c++; }
    try { t.setSelectionRange(p, p); } catch (_) { /* bỏ qua */ }
  }
});
const moneyField = (key, label, val, extra = '') =>
  `<label class="fld"><span>${esc(label)}</span><input data-money data-k="${key}" inputmode="numeric" autocomplete="off" placeholder="0" class="mi" ${extra} value="${val > 0 ? fmtNum(val) : ''}"></label>`;
const textField = (key, label, val, ph = '') =>
  `<label class="fld"><span>${esc(label)}</span><input data-k="${key}" maxlength="60" autocomplete="off" placeholder="${esc(ph)}" value="${esc(val)}"></label>`;
const CAL_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
const dateField = (key, label, day) =>
  `<div class="fld"><span>${esc(label)}</span><input type="hidden" data-k="${key}" data-date value="${isoOf(day)}"><button type="button" class="dpbtn" data-dp aria-haspopup="dialog" aria-label="${esc(label)}: chọn ngày"><span class="dpt">${fmtDate(day)}</span>${CAL_SVG}</button></div>`;
/* Bộ chọn ngày riêng (lịch đơn giản, bắt đầu từ T2), thay cho lịch mặc định của trình duyệt. */
const setDateVal = (input, iso) => {
  input.value = iso;
  const d = fromIso(iso), t = input.parentElement && input.parentElement.querySelector('.dpt');
  if (t && d != null) t.textContent = fmtDate(d);
};
let dp = null;
function closeDp(refocus) {
  if (!dp) return;
  const b = dp.btn; dp.el.remove(); dp = null;
  if (refocus && b.isConnected) b.focus();
}
function placeDp() {
  if (!dp) return;
  const r = dp.btn.getBoundingClientRect(), w = dp.el.offsetWidth, h = dp.el.offsetHeight, gap = 4, pad = 8;
  let top = r.bottom + gap; if (top + h > innerHeight - pad) top = Math.max(pad, r.top - h - gap);
  let left = Math.min(r.left, innerWidth - w - pad); left = Math.max(pad, left);
  dp.el.style.top = top + 'px'; dp.el.style.left = left + 'px';
}
function drawDp(focusDay) {
  const { y, m, input } = dp, sel = fromIso(input.value), t = today(), first = dayOf(y, m, 1), lead = (dow(first) + 6) % 7, n = monthEnd(first) - first + 1;
  const fd = focusDay != null ? focusDay : (sel != null && ymKey(sel) === y * 100 + m ? sel : ymKey(t) === y * 100 + m ? t : first);
  let cells = '<span></span>'.repeat(lead);
  for (let i = 0; i < n; i++) {
    const d = first + i;
    cells += `<button type="button" class="dpd${d === sel ? ' on' : ''}${d === t ? ' today' : ''}" data-dpd="${d}" tabindex="${d === fd ? 0 : -1}"${d === sel ? ' aria-pressed="true"' : ''} aria-label="${d === t ? 'Hôm nay, ' : ''}${fmtDate(d)}">${i + 1}</button>`;
  }
  const arrow = dir => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${dir < 0 ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6'}"/></svg>`;
  dp.el.innerHTML = `<div class="dph"><button type="button" class="dpn" data-dpm="-1" aria-label="Tháng trước">${arrow(-1)}</button><b aria-live="polite">Tháng ${m}/${y}</b><button type="button" class="dpn" data-dpm="1" aria-label="Tháng sau">${arrow(1)}</button></div>` +
    `<div class="dpw">${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(x => `<span>${x}</span>`).join('')}</div><div class="dpg">${cells}</div><button type="button" class="dptoday" data-dptoday>Hôm nay</button>`;
  placeDp();
}
function openDp(btn) {
  const input = btn.parentElement.querySelector('[data-date]'); if (!input) return;
  closeDp();
  const cur = fromIso(input.value) ?? today(), p = parts(cur);
  const el = document.createElement('div'); el.className = 'dp'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Chọn ngày');
  document.body.appendChild(el);
  dp = { el, input, btn, y: p.y, m: p.m };
  drawDp(cur);
  const c = $('.dpd[tabindex="0"]', el); if (c) c.focus();
}
function pickDp(day) {
  const { input } = dp;
  setDateVal(input, isoOf(day)); closeDp(true);
  input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true }));
}
function moveDp(day) { // chuyển ô đang chọn bằng bàn phím, sang tháng khác nếu cần
  const p = parts(day);
  if (p.y !== dp.y || p.m !== dp.m) { dp.y = p.y; dp.m = p.m; drawDp(day); } else $$('.dpd', dp.el).forEach(b => { b.tabIndex = +b.dataset.dpd === day ? 0 : -1; });
  const b = $(`.dpd[data-dpd="${day}"]`, dp.el); if (b) b.focus();
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-dp]');
  if (b) { e.preventDefault(); if (dp && dp.btn === b) closeDp(); else openDp(b); return; }
  if (!dp || !dp.el.contains(e.target)) return;
  const x = e.target.closest('button'); if (!x) return;
  if (x.dataset.dpd) pickDp(+x.dataset.dpd);
  else if (x.dataset.dptoday !== undefined) pickDp(today());
  else if (x.dataset.dpm) { const q = parts(addMonths(dayOf(dp.y, dp.m, 1), +x.dataset.dpm)); dp.y = q.y; dp.m = q.m; drawDp(); }
});
document.addEventListener('pointerdown', e => { if (dp && !dp.el.contains(e.target) && !dp.btn.contains(e.target)) closeDp(); }, true);
document.addEventListener('keydown', e => {
  if (!dp) return;
  if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); closeDp(true); return; }
  if (!dp.el.contains(document.activeElement)) return;
  const a = document.activeElement, cur = a && a.dataset && a.dataset.dpd ? +a.dataset.dpd : null; if (cur == null) return;
  const K = { ArrowLeft: cur - 1, ArrowRight: cur + 1, ArrowUp: cur - 7, ArrowDown: cur + 7, PageUp: addMonths(cur, e.shiftKey ? -12 : -1), PageDown: addMonths(cur, e.shiftKey ? 12 : 1),
    Home: cur - ((dow(cur) + 6) % 7), End: cur + 6 - ((dow(cur) + 6) % 7) };
  if (K[e.key] != null && K[e.key] >= 0 && K[e.key] <= DMAX) { e.preventDefault(); moveDp(K[e.key]); }
  else if (e.key === 'Tab') closeDp();
}, true);
document.addEventListener('change', e => { const t = e.target; if (t.matches && t.matches('[data-date]')) setDateVal(t, t.value); });
window.addEventListener('resize', () => placeDp());
document.addEventListener('scroll', () => placeDp(), true);
const accOptions = sel => S.accounts.map(a => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
function values(el) {
  const v = {};
  $$('[data-k]', el).forEach(i => { v[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.dataset.money !== undefined ? digits(i.value).slice(0, 12) : i.value; });
  return v;
}

/* ====================== Hộp thoại ====================== */
function accountDialog(a) {
  const cur = a || { name: '', balance: 0, include: true };
  sheet({
    title: a ? 'Sửa tài khoản' : 'Thêm tài khoản',
    body: textField('name', 'Tên tài khoản', cur.name, 'VD: MB Bank, tiền mặt') + moneyField('bal', 'Số dư hiện tại', Math.abs(cur.balance)) +
      `<label class="check"><input type="checkbox" data-k="neg" ${cur.balance < 0 ? 'checked' : ''}> Số dư âm</label>
       <label class="check"><input type="checkbox" data-k="inc" ${cur.include ? 'checked' : ''}> Tính vào tổng tiền</label>` +
      (a ? '<button class="link danger" data-del style="align-self:flex-start">Xóa tài khoản</button>' : ''),
    onMount: (el, rec) => {
      const del = $('[data-del]', el);
      if (del) del.onclick = () => confirmDlg('Xóa tài khoản?', `Xóa "${cur.name}"? Các giao dịch cũ vẫn được giữ.`, 'Xóa', () => { commit(() => { S.accounts = S.accounts.filter(x => x.id !== cur.id); }); rec.close(); });
    },
    actions: [cancel, {
      label: 'Lưu', kind: 'primary', fn: el => {
        const v = values(el);
        if (!v.name.trim()) { toast('Hãy nhập tên tài khoản'); return false; }
        saveAccount({ id: cur.id, name: v.name.trim(), balance: (+v.bal || 0) * (v.neg ? -1 : 1), include: v.inc });
      },
    }],
  });
}

/* Trả nợ: mỗi dòng một ô số tiền, có thể trả một phần. */
function payDialog(list, title) {
  list = list.filter(i => remOf(i) > 0); if (!list.length) return;
  const cand = S.accounts.filter(a => a.include).sort((a, b) => b.balance - a.balance);
  const need = sum(list, remOf);
  const first = cand.find(a => a.balance >= need) || cand[0] || S.accounts[0];
  const sel = first ? first.id : null;
  sheet({
    title,
    body: `<div>${list.map(i => `<div class="payrow" style="margin-bottom:0.625rem"><div class="grow"><b>${esc(debtName(i.debtId))}</b><div class="muted">Kỳ ${fmtDate(i.day)} • còn ${money(remOf(i))}</div></div><label class="fld"><span>Số tiền trả</span><input data-money data-pid="${i.id}" inputmode="numeric" class="mi" value="${fmtNum(remOf(i))}"></label></div>`).join('')}</div>
      <div class="kv"><span>Tổng trả</span><b id="ptotal"></b></div>
      <div><div class="lbl" style="margin-bottom:0.25rem">Trừ từ tài khoản</div>
      ${S.accounts.map(a => `<label class="opt"><input type="radio" name="pay" value="${a.id}" ${a.id === sel ? 'checked' : ''}><span class="grow">${esc(a.name)}<span class="muted"> • ${money(a.balance)}</span></span></label>`).join('')}
      <label class="opt"><input type="radio" name="pay" value="" ${sel == null ? 'checked' : ''}><span class="grow">Không trừ vào tài khoản nào</span></label></div>
      <div class="err" id="perr"></div>`,
    onMount: el => {
      const read = () => list.map(i => ({ ins: i, amount: numD($(`[data-pid="${i.id}"]`, el).value) || 0 }));
      const upd = () => {
        const items = read(), tot = sum(items, x => x.amount);
        $('#ptotal', el).textContent = money(tot);
        const r = $('input[name=pay]:checked', el), a = r && r.value ? acc(+r.value) : null;
        const over = items.find(x => x.amount > remOf(x.ins));
        $('#perr', el).textContent = over ? `Số tiền vượt quá số còn lại của ${debtName(over.ins.debtId)}.` : a && a.balance < tot ? 'Số dư tài khoản này không đủ, sau khi trả sẽ bị âm.' : '';
      };
      el.addEventListener('input', upd); el.addEventListener('change', upd); upd();
    },
    actions: [cancel, {
      label: 'Xác nhận trả', kind: 'primary', fn: el => {
        const items = list.map(i => ({ ins: i, amount: numD($(`[data-pid="${i.id}"]`, el).value) || 0 }));
        if (!sum(items, x => x.amount)) { toast('Hãy nhập số tiền cần trả'); return false; }
        if (items.some(x => x.amount > remOf(x.ins))) { toast('Có khoản vượt quá số còn lại'); return false; }
        const r = $('input[name=pay]:checked', el);
        payItems(items, r && r.value ? +r.value : null, today());
      },
    }],
  });
}

/* Chi tiết một kỳ: sửa số tiền/ngày (có thể áp dụng cho các kỳ sau), xem và hoàn tác các khoản đã trả. */
function insDialog(ins) {
  const paid = paidAmt(ins), pays = paysOf(ins);
  const hasLater = S.ins.some(x => x.debtId === ins.debtId && x.day > ins.day && paidAmt(x) === 0);
  sheet({
    title: `${debtName(ins.debtId)} • kỳ ${fmtDate(ins.day)}`,
    body: `<div class="kv"><span>Đã trả</span><b>${money(paid)}</b></div><div class="kv" style="margin-top:-0.5rem"><span>Còn lại</span><b>${money(remOf(ins))}</b></div>` +
      moneyField('amount', 'Số tiền của kỳ này', ins.amount) + dateField('day', 'Ngày đến hạn', ins.day) +
      (hasLater ? '<label class="check"><input type="checkbox" data-k="later"> Áp dụng số tiền này cho cả các kỳ sau (chưa trả)</label><label class="check"><input type="checkbox" data-k="laterDay"> Áp dụng ngày này cho cả các kỳ sau (chưa trả)</label><div class="muted" id="lhint"></div>' : '') +
      (pays.length ? `<div><div class="lbl" style="margin-bottom:0.375rem">Các khoản đã trả</div>${pays.map(t => `<div class="rec"><span>${fmtDate(t.day)} • ${acc(t.accId) ? esc(acc(t.accId).name) : 'không trừ tài khoản'} • <b>${money(t.amount)}</b></span><button class="link danger" data-undo="${t.id}">Hoàn tác</button></div>`).join('')}</div>` : '') +
      `<button class="btn ghost" data-adj>Điều chỉnh nhiều kỳ…</button><div class="err" id="ierr"></div><button class="link danger" data-del style="align-self:flex-start">Xóa kỳ này</button>`,
    onMount: (el, rec) => {
      const hint = () => {
        const h = $('#lhint', el); if (!h) return;
        const nd = fromIso($('[data-k=day]', el).value) ?? ins.day, on = $('[data-k=laterDay]', el).checked, L = laterOf(ins);
        if (!on) { h.textContent = ''; return; }
        if (nd === ins.day) { h.textContent = 'Hãy đổi ngày ở trên, các kỳ sau sẽ dời theo cùng ngày trong tháng.'; return; }
        const a = shiftedDay(L[0], ins.day, nd), z = shiftedDay(L[L.length - 1], ins.day, nd);
        h.textContent = `${L.length} kỳ sau sẽ dời sang ngày ${parts(nd).d} hằng tháng: ${fmtDate(a)}${L.length > 1 ? ' … ' + fmtDate(z) : ''}.`;
      };
      el.addEventListener('change', hint); el.addEventListener('input', hint);
      $('[data-adj]', el).onclick = () => { const d = S.debts.find(x => x.id === ins.debtId); if (d) adjDialog(d, ins.id, rec); };
      $$('[data-undo]', el).forEach(b => { b.onclick = () => { undoPayment(+b.dataset.undo); rec.close(); toast('Đã hoàn tác, số dư được hoàn lại'); }; });
      $('[data-del]', el).onclick = () => {
        if (paid > 0) {
          confirmDlg('Xóa kỳ này?', `Kỳ này đã có ${money(paid)} đã trả. Các khoản trả sẽ được hoàn tác (tiền về lại tài khoản đã trả) rồi kỳ bị xóa.`, 'Hoàn tác & xóa', () => { pays.forEach(t => undoPayment(t.id)); commit(() => { S.ins = S.ins.filter(i => i !== ins); }); rec.close(); });
          return;
        }
        commit(() => { S.ins = S.ins.filter(i => i !== ins); }); rec.close();
      };
    },
    actions: [cancel, {
      label: 'Lưu', kind: 'primary', fn: el => {
        const v = values(el), amount = +v.amount || 0;
        if (amount < paid) { $('#ierr', el).textContent = `Số tiền không thể nhỏ hơn số đã trả (${money(paid)}).`; return false; }
        saveIns(ins, { amount, day: fromIso(v.day) ?? ins.day, later: !!v.later, laterDay: !!v.laterDay });
      },
    }],
  });
}

/* Điều chỉnh nhiều kỳ liên tiếp: cộng thêm (mua thêm PayLater), giảm bớt (thanh toán trước / được giảm), hoặc đặt lại số tiền. */
function adjDialog(d, presetId, parent) {
  const ed0 = S.ins.filter(i => i.debtId === d.id && remOf(i) > 0).sort((a, b) => a.day - b.day);
  if (!ed0.length) { toast('Khoản nợ này không còn kỳ nào để điều chỉnh'); return; }
  const cand = S.accounts.filter(a => a.include).sort((a, b) => b.balance - a.balance);
  const v = { mode: 'add', x: 0, per: 'total', strat: 'even', startId: presetId && ed0.some(i => i.id === presetId) ? presetId : ed0[0].id, n: 1, accId: (cand[0] || S.accounts[0] || {}).id ?? null };
  const rec = sheet({
    title: `Điều chỉnh ${d.name}`,
    actions: [cancel, {
      label: 'Áp dụng', kind: 'primary', fn: el => {
        const plan = planAdjust(d, v);
        if (plan.err || !plan.rows.length) return false;
        applyAdjust(d, plan, v.mode === 'sub' ? v.accId : null, v.mode);
        if (parent) parent.close();
        toast(`Đã điều chỉnh ${plan.rows.length} kỳ`);
      },
    }],
  });
  const body = $('.sbody', rec.el), btn = rec.acts[1].btn;
  const sumEl = document.createElement('div'); sumEl.className = 'fsum'; sumEl.id = 'asum'; $('.sfoot', rec.el).prepend(sumEl); // luôn thấy kết quả dù cuộn
  const upd = () => {
    const pl = planAdjust(d, v), box = $('#aprev', body), tot0 = sum(pl.ed, remOf);
    let h = '';
    if (pl.rows.length) {
      const delta = sum(pl.rows, r => r.to - r.from);
      h = `<div class="lbl" style="margin-bottom:0.25rem">Xem trước • ${pl.rows.length} kỳ thay đổi</div>` +
        pl.rows.slice(0, 8).map(r => `<div class="kv"><span>${dt(r.ins.day)}</span><b>${fmtNum(r.from)} → ${r.to ? fmtNum(r.to) + 'đ' : 'xóa kỳ'}</b></div>`).join('') +
        (pl.rows.length > 8 ? `<div class="muted">… và ${pl.rows.length - 8} kỳ nữa</div>` : '') +
        `<div class="kv" style="border-top:1px solid var(--line);margin-top:0.25rem"><span>Nợ còn lại</span><b>${fmtNum(tot0)} → ${fmtNum(tot0 + delta)}đ</b></div>`;
    }
    const a = v.mode === 'sub' && v.accId != null ? acc(v.accId) : null;
    const warn = !pl.err && a && a.balance < pl.total ? 'Số dư tài khoản này không đủ, sau khi trừ sẽ bị âm.' : '';
    box.innerHTML = h;
    const delta2 = sum(pl.rows, r => r.to - r.from);
    sumEl.className = 'fsum' + (pl.err ? ' bad' : '');
    sumEl.textContent = pl.err ? pl.err : pl.rows.length ? `${pl.rows.length} kỳ thay đổi • nợ còn lại ${fmtNum(tot0)} → ${fmtNum(tot0 + delta2)}đ${warn ? ' • ' + warn : ''}` : 'Nhập số tiền để xem kết quả';
    btn.disabled = !!pl.err || !pl.rows.length;
  };
  const draw = () => {
    const ed = ed0.filter(i => remOf(i) > 0);
    const range = (v.mode !== 'sub' || v.strat === 'even') ? 'both' : v.strat === 'first' ? 'start' : 'none';
    const lbl = { add: 'Số tiền cộng thêm', sub: 'Số tiền giảm', set: 'Số tiền mới của mỗi kỳ' }[v.mode];
    body.innerHTML = `<div class="seg" style="margin:0">${[['add', 'Cộng thêm'], ['sub', 'Giảm bớt'], ['set', 'Đặt lại']].map(([k, l]) => `<button class="${v.mode === k ? 'on' : ''}" data-mode="${k}">${l}</button>`).join('')}</div>
      <div class="muted">${{ add: 'Dùng khi mua thêm (VD: PayLater), tiền cộng vào các kỳ bạn chọn.', sub: 'Dùng khi thanh toán trước hoặc được giảm nợ, làm các kỳ nhẹ đi hoặc rút ngắn thời hạn.', set: 'Đổi số tiền của nhiều kỳ liên tiếp về cùng một giá trị.' }[v.mode]}</div>
      ${moneyField('x', lbl, v.x)}
      ${v.mode === 'sub' ? `<label class="fld"><span>Cách trừ</span><select data-k="strat"><option value="even" ${v.strat === 'even' ? 'selected' : ''}>Chia cho các kỳ liên tiếp</option><option value="last" ${v.strat === 'last' ? 'selected' : ''}>Từ kỳ cuối ngược lại (rút ngắn thời hạn)</option><option value="first" ${v.strat === 'first' ? 'selected' : ''}>Từ kỳ chọn, hết kỳ này sang kỳ sau</option></select></label>` : ''}
      ${v.mode !== 'set' && range === 'both' ? `<div class="seg" style="margin:0"><button class="${v.per === 'total' ? 'on' : ''}" data-per="total">Chia đều tổng</button><button class="${v.per === 'each' ? 'on' : ''}" data-per="each">Mỗi kỳ một số</button></div>` : ''}
      ${range !== 'none' ? `<label class="fld"><span>${range === 'both' ? 'Bắt đầu từ kỳ' : 'Bắt đầu từ kỳ'}</span><select data-k="startId">${ed.map(i => `<option value="${i.id}" ${i.id === v.startId ? 'selected' : ''}>${fmtDate(i.day)} • ${money(i.amount)}</option>`).join('')}</select></label>` : ''}
      ${range === 'both' ? `<div><div class="lbl" style="margin-bottom:0.375rem">Áp dụng cho bao nhiêu kỳ liên tiếp</div><div class="row" style="gap:0.5rem;flex-wrap:wrap">${[1, 2, 3].map(n => `<button class="chip ${v.n === n ? 'on' : ''}" data-n="${n}">${n}</button>`).join('')}<button class="chip ${v.n >= 999 ? 'on' : ''}" data-n="999">Tất cả còn lại</button><input class="nbox" data-k="n" inputmode="numeric" aria-label="Số kỳ" placeholder="Khác" value="${v.n > 3 && v.n < 999 ? v.n : ''}"></div></div>` : ''}
      <div id="aprev"></div>
      ${v.mode === 'sub' && S.accounts.length ? `<div><div class="lbl" style="margin-bottom:0.25rem">Số tiền này tôi đã thanh toán từ</div>${S.accounts.map(a => `<label class="opt"><input type="radio" name="apay" value="${a.id}" ${a.id === v.accId ? 'checked' : ''}><span class="grow">${esc(a.name)}<span class="muted"> • ${money(a.balance)}</span></span></label>`).join('')}<label class="opt"><input type="radio" name="apay" value="" ${v.accId == null ? 'checked' : ''}><span class="grow">Không trừ vào tài khoản (được giảm/hoàn nợ)</span></label></div>` : ''}`;
    upd();
  };
  body.addEventListener('input', e => {
    const t = e.target, k = t.dataset && t.dataset.k; if (!k) return;
    if (k === 'x') v.x = numD(t.value) || 0;
    else if (k === 'n') { t.value = digits(t.value).slice(0, 3); v.n = Math.max(1, +t.value || 1); $$('[data-n]', body).forEach(c => c.classList.remove('on')); }
    upd();
  });
  body.addEventListener('change', e => {
    const t = e.target;
    if (t.name === 'apay') { v.accId = t.value ? +t.value : null; upd(); }
    else if (t.dataset && t.dataset.k === 'strat') { v.strat = t.value; draw(); }
    else if (t.dataset && t.dataset.k === 'startId') { v.startId = +t.value; upd(); }
  });
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-mode],[data-per],[data-n]'); if (!b) return;
    if (b.dataset.mode) { v.mode = b.dataset.mode; draw(); const f = $('[data-k=x]', body); if (f && !v.x) f.focus(); }
    else if (b.dataset.per) { v.per = b.dataset.per; draw(); }
    else { v.n = +b.dataset.n; $$('[data-n]', body).forEach(c => c.classList.toggle('on', c === b)); const nb = $('.nbox', body); if (nb) nb.value = ''; upd(); }
  });
  draw();
  const f = $('[data-k=x]', body); if (f) f.focus();
}

/* Mua trả góp (PayLater...): một hộp thoại để ghi khoản chi và cộng tiền vào các kỳ. */
function buyDialog(presetId) {
  const t0 = today();
  const nextStart = id => { const u = S.ins.filter(i => i.debtId === id && remOf(i) > 0).sort((a, b) => a.day - b.day)[0]; return u ? u.day : addMonths(t0, 1); };
  const d0 = presetId != null ? presetId : S.debts.length ? S.debts[0].id : 'new';
  const v = { debt: d0, newName: '', note: '', amount: 0, n: 1, start: isoOf(d0 === 'new' ? addMonths(t0, 1) : nextStart(d0)), touched: false, cat: S.last.EXPENSE || 'Tiêu sản', rec: true };
  const rec = sheet({
    title: 'Mua trả góp',
    actions: [cancel, {
      label: 'Ghi nhận', kind: 'primary', fn: () => {
        if (v.debt === 'new' && !v.newName.trim()) { toast('Hãy nhập tên khoản nợ'); return false; }
        if (!(+v.amount > 0)) { toast('Hãy nhập số tiền'); return false; }
        const rows = planBuy(v); if (!rows.length) { toast('Ngày kỳ đầu chưa hợp lệ'); return false; }
        applyBuy(v, rows); toast(`Đã cộng ${money(+v.amount)} vào ${rows.length} kỳ`);
      },
    }],
  });
  const body = $('.sbody', rec.el), btn = rec.acts[1].btn;
  const sumEl = document.createElement('div'); sumEl.className = 'fsum'; $('.sfoot', rec.el).prepend(sumEl);
  const upd = () => {
    const rows = planBuy(v), box = $('#bprev', body);
    box.innerHTML = rows.length ? `<div class="lbl" style="margin-bottom:0.25rem">Xem trước • ${rows.length} kỳ</div>` + rows.slice(0, 8).map(r => `<div class="kv"><span>${dt(r.day)}</span><b>${r.ins ? fmtNum(r.from) + ' → ' : 'kỳ mới '}${fmtNum(r.to)}đ</b></div>`).join('') + (rows.length > 8 ? `<div class="muted">… và ${rows.length - 8} kỳ nữa</div>` : '') : '';
    sumEl.textContent = rows.length ? `Cộng ${money(+v.amount)} vào ${rows.length} kỳ, kỳ cuối ${fmtDate(rows[rows.length - 1].day)}` : 'Nhập số tiền và số kỳ để xem kết quả';
    btn.disabled = !rows.length;
  };
  const draw = () => {
    body.innerHTML = `<label class="fld"><span>Khoản nợ</span><select data-k="debt">${S.debts.map(d => `<option value="${d.id}" ${v.debt === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}<option value="new" ${v.debt === 'new' ? 'selected' : ''}>+ Khoản nợ mới…</option></select></label>
      ${v.debt === 'new' ? textField('newName', 'Tên khoản nợ mới', v.newName, 'VD: Shopee SPayLater') : ''}
      ${textField('note', 'Mua gì', v.note, 'VD: tai nghe, đồ ăn')}
      ${moneyField('amount', 'Số tiền mua', v.amount)}
      <div><div class="lbl" style="margin-bottom:0.375rem">Trả góp trong mấy kỳ (tháng)</div><div class="row" style="gap:0.5rem;flex-wrap:wrap">${[1, 2, 3, 6, 12].map(n => `<button class="chip ${v.n === n ? 'on' : ''}" data-n="${n}">${n}</button>`).join('')}<input class="nbox" data-k="n" inputmode="numeric" aria-label="Số kỳ" placeholder="Khác" value="${[1, 2, 3, 6, 12].includes(v.n) ? '' : v.n}"></div></div>
      ${dateField('start', 'Kỳ đầu trả vào ngày', fromIso(v.start) ?? addMonths(t0, 1))}
      <label class="fld"><span>Danh mục chi</span><select data-k="cat">${withCur(allCats(), v.cat).map(c => `<option ${c === v.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
      <label class="check"><input type="checkbox" data-k="rec" ${v.rec ? 'checked' : ''}> Ghi vào Thu chi như một khoản chi (chưa trừ tiền tài khoản)</label>
      <div id="bprev"></div>`;
    upd();
  };
  body.addEventListener('input', e => {
    const t = e.target, k = t.dataset && t.dataset.k; if (!k) return;
    if (k === 'amount') v.amount = numD(t.value) || 0;
    else if (k === 'n') { t.value = digits(t.value).slice(0, 2); v.n = Math.max(1, +t.value || 1); $$('[data-n]', body).forEach(c => c.classList.remove('on')); }
    else if (k === 'newName' || k === 'note') v[k] = t.value;
    upd();
  });
  body.addEventListener('change', e => {
    const t = e.target, k = t.dataset && t.dataset.k; if (!k) return;
    if (k === 'debt') { v.debt = t.value === 'new' ? 'new' : +t.value; if (!v.touched) v.start = isoOf(v.debt === 'new' ? addMonths(t0, 1) : nextStart(v.debt)); draw(); }
    else if (k === 'start') { v.start = t.value; v.touched = true; upd(); }
    else if (k === 'cat') v.cat = t.value;
    else if (k === 'rec') v.rec = t.checked;
  });
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-n]'); if (!b) return;
    v.n = +b.dataset.n; $$('[data-n]', body).forEach(c => c.classList.toggle('on', c === b)); const nb = $('.nbox', body); if (nb) nb.value = ''; upd();
  });
  draw();
  const f = $('[data-k=note]', body); if (f) f.focus();
}

/* Thêm / sửa khoản nợ. Nợ có thể chia nhiều đợt: ví dụ 3 kỳ × 5.000.000đ rồi 4 kỳ × 4.000.000đ. */
function debtDialog(d) {
  const isNew = !d;
  const last = d ? Math.max(0, ...S.ins.filter(i => i.debtId === d.id).map(i => i.day)) : 0;
  const startDef = last ? addMonths(last, 1) : addMonths(today(), 1);
  const ph = [{ n: isNew ? 12 : 0, amt: 0 }];
  sheet({
    title: isNew ? 'Thêm khoản nợ' : 'Sửa khoản nợ',
    body: textField('name', 'Tên khoản nợ', isNew ? '' : d.name, 'VD: Mcredit, TikTok PayLater') +
      `<div><div class="lbl" style="color:var(--ink);font-weight:650;margin-bottom:0.125rem">${isNew ? 'Lịch trả hằng tháng' : 'Thêm các kỳ trả tiếp theo'}</div>
       <div class="muted">${isNew ? 'Nhập từng đợt. Nếu số tiền đổi theo giai đoạn, thêm đợt mới.' : 'Để trống nếu chỉ đổi tên. Muốn đổi số tiền của kỳ có sẵn, bấm vào kỳ đó trong Lịch nợ.'}</div></div>` +
      dateField('start', isNew ? 'Kỳ đầu tiên' : 'Kỳ tiếp theo bắt đầu từ', startDef) +
      '<div id="phases"></div><button class="link" data-addph style="align-self:flex-start">+ Thêm đợt (số tiền đổi)</button><div class="muted" id="pprev"></div>' +
      (isNew ? '' : '<button class="link danger" data-del style="align-self:flex-start">Xóa khoản nợ này</button>'),
    onMount: (el, rec) => {
      const box = $('#phases', el);
      const preview = () => {
        const v = ph.filter(p => p.n > 0 && p.amt > 0), n = sum(v, p => p.n);
        const start = fromIso($('[data-k=start]', el).value) ?? startDef;
        $('#pprev', el).textContent = n ? `Tổng ${n} kỳ • ${money(sum(v, p => p.n * p.amt))} • kết thúc ${fmtDate(addMonths(start, n - 1))}` : '';
      };
      const draw = () => {
        box.innerHTML = ph.map((p, i) => `<div class="phase"><label class="fld"><span>Số kỳ</span><input data-pn="${i}" inputmode="numeric" value="${p.n || ''}" placeholder="0"></label><label class="fld"><span>Số tiền mỗi kỳ</span><input data-money data-pa="${i}" inputmode="numeric" class="mi" placeholder="0" value="${p.amt ? fmtNum(p.amt) : ''}"></label>${ph.length > 1 ? `<button class="x" data-rm="${i}" aria-label="Xóa đợt">✕</button>` : '<span></span>'}</div>`).join('');
        preview();
      };
      el.addEventListener('input', e => {
        const t = e.target;
        if (t.dataset.pn !== undefined) { t.value = digits(t.value).slice(0, 3); ph[+t.dataset.pn].n = +t.value || 0; }
        else if (t.dataset.pa !== undefined) ph[+t.dataset.pa].amt = numD(t.value) || 0;
        preview();
      });
      el.addEventListener('change', e => { if (e.target.dataset.k === 'start') preview(); });
      el.addEventListener('click', e => {
        if (e.target.closest('[data-addph]')) {
          const prev = ph[ph.length - 1]; ph.push({ n: 0, amt: prev ? prev.amt : 0 }); draw();
          const ins = $$('[data-pn]', el); ins[ins.length - 1].focus();
        }
        const rm = e.target.closest('[data-rm]'); if (rm) { ph.splice(+rm.dataset.rm, 1); draw(); }
      });
      const del = $('[data-del]', el);
      if (del) del.onclick = () => confirmDlg(`Xóa khoản nợ "${d.name}"?`, 'Toàn bộ các kỳ trả của khoản này sẽ bị xóa; các khoản đã trả sẽ được hoàn lại vào tài khoản.', 'Xóa', () => { deleteDebt(d.id); rec.close(); });
      draw();
    },
    actions: [cancel, {
      label: 'Lưu', kind: 'primary', fn: el => {
        const v = values(el);
        if (!v.name.trim()) { toast('Hãy nhập tên khoản nợ'); return false; }
        const valid = ph.filter(p => p.n > 0 && p.amt > 0);
        if (isNew && !valid.length) { toast('Hãy nhập số kỳ và số tiền mỗi kỳ'); return false; }
        saveDebt(d, v.name.trim(), fromIso(v.start) ?? startDef, valid);
      },
    }],
  });
}

/* Gợi ý "chi tiết" từ các lần trước cùng loại và danh mục (mới nhất trước) → số tiền lần gần nhất. */
function noteSugg(type, cat) {
  const m = new Map();
  for (let i = S.txns.length - 1; i >= 0 && m.size < 40; i--) {
    const t = S.txns[i];
    if (t.type === type && t.cat === cat && t.note && !m.has(t.note)) m.set(t.note, t.amount);
  }
  return m;
}
function cloneTxn(t, day) {
  const c = { type: t.type, amount: t.amount, accId: t.accId, toAccId: t.toAccId, cat: t.cat, note: t.note, day, insId: null };
  saveTxn(null, c); return c;
}
function txnDialog(old, defDay) {
  if (!S.accounts.length) { toast('Hãy thêm ít nhất một tài khoản ở tab Tổng quan trước'); return; }
  const a0 = old && old.accId != null ? old.accId : S.accounts[0].id;
  const defCat = t => (S.last[t] && allCats().includes(S.last[t]) ? S.last[t] : (t === 'EXPENSE' ? 'Sinh hoạt' : 'Công việc'));
  const v = {
    type: old ? old.type : 'EXPENSE', amount: old ? old.amount : 0, acc: a0,
    to: old && old.toAccId != null ? old.toAccId : (S.accounts.find(a => a.id !== a0) || {}).id,
    cat: old ? old.cat : defCat('EXPENSE'), note: old ? old.note : '', day: isoOf(old ? old.day : defDay ?? today()), adding: false,
  };
  const rec = sheet({
    title: old ? 'Sửa giao dịch' : 'Thêm giao dịch',
    actions: [cancel, {
      label: 'Lưu', kind: 'primary', fn: () => {
        const amount = +v.amount || 0;
        if (amount <= 0) { toast('Hãy nhập số tiền'); return false; }
        if (v.type === 'TRANSFER' && (v.to == null || +v.to === +v.acc)) { toast('Chọn hai tài khoản khác nhau'); return false; }
        saveTxn(old, { type: v.type, amount, accId: +v.acc, toAccId: v.type === 'TRANSFER' ? +v.to : null, cat: v.type === 'TRANSFER' ? 'Chuyển tiền' : v.cat, note: v.note.trim().slice(0, MAXNOTE), day: fromIso(v.day) ?? today(), insId: null });
      },
    }],
  });
  const body = $('.sbody', rec.el);
  const draw = () => {
    body.innerHTML = `
      <div class="seg" style="margin:0">${[['EXPENSE', 'Chi'], ['INCOME', 'Thu'], ['TRANSFER', 'Chuyển']].map(([k, l]) => `<button class="${v.type === k ? 'on' : ''}" data-type="${k}">${l}</button>`).join('')}</div>
      ${moneyField('amount', 'Số tiền', v.amount)}
      ${v.type === 'TRANSFER'
        ? `<label class="fld"><span>Từ tài khoản</span><select data-k="acc">${accOptions(+v.acc)}</select></label><label class="fld"><span>Đến tài khoản</span><select data-k="to">${accOptions(+v.to)}</select></label>`
        : `<div><div class="lbl" style="margin-bottom:0.5rem">Danh mục</div><div class="chips wrap">${withCur(allCats(), v.cat).map(c => `<button class="chip ${v.cat === c ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}<button class="chip" data-newcat>+ Mới</button><button class="chip" data-managecats>Quản lý</button></div>
           ${v.adding ? '<div class="row" style="margin-top:0.5rem"><input class="fld" data-newname placeholder="Tên danh mục mới" style="flex:1;min-width:0;min-height:2.375rem;border:1px solid var(--line2);border-radius:0.5rem;padding:0 0.75rem;font:inherit;background:var(--bg);color:var(--ink)"><button class="btn sm" data-addcat>Thêm</button></div>' : ''}</div>
           <label class="fld"><span>Chi tiết (tùy chọn)</span><input data-k="note" maxlength="200" list="nl" autocomplete="off" placeholder="${v.type === 'INCOME' ? 'VD: lương tháng 12, cổ tức' : 'VD: cổ phiếu, trả sữa, ăn vặt'}" value="${esc(v.note)}"><datalist id="nl">${[...noteSugg(v.type, v.cat).keys()].map(n => `<option value="${esc(n)}">`).join('')}</datalist></label>
           <label class="fld"><span>Tài khoản</span><select data-k="acc">${accOptions(+v.acc)}</select></label>`}
      ${dateField('day', 'Ngày', fromIso(v.day) ?? today())}
      ${old ? '<button class="btn ghost" data-dup>Nhân bản sang hôm nay</button><button class="link danger" data-del style="align-self:flex-start">Xóa giao dịch (hoàn lại số dư)</button>' : ''}`;
    const del = $('[data-del]', body);
    if (del) del.onclick = () => { deleteTxn(old); rec.close(); };
    const dup = $('[data-dup]', body);
    if (dup) dup.onclick = () => { const c = cloneTxn(old, today()); rec.close(); toast('Đã nhân bản sang hôm nay', { label: 'Hoàn tác', fn: () => deleteTxn(c) }); };
  };
  body.addEventListener('input', e => {
    const t = e.target, k = t.dataset && t.dataset.k;
    if (k) v[k] = k === 'amount' ? numD(t.value) || 0 : t.value;
  });
  body.addEventListener('change', e => {
    const k = e.target.dataset && e.target.dataset.k; if (!k || k === 'amount') return;
    v[k] = e.target.value;
    if (k === 'note' && !v.amount) { // chọn lại chi tiết đã dùng: tự điền số tiền lần trước
      const a = noteSugg(v.type, v.cat).get(e.target.value);
      if (a) { v.amount = a; const f = $('[data-k=amount]', body); if (f) f.value = fmtNum(a); }
    }
  });
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-type],[data-cat],[data-newcat],[data-addcat],[data-managecats]'); if (!b) return;
    if (b.dataset.type) { v.type = b.dataset.type; if (v.type !== 'TRANSFER') v.cat = defCat(v.type); v.adding = false; draw(); }
    else if (b.dataset.cat !== undefined) {
      v.cat = b.dataset.cat; $$('[data-cat]', body).forEach(c => c.classList.toggle('on', c === b));
      const dl = $('#nl', body); if (dl) dl.innerHTML = [...noteSugg(v.type, v.cat).keys()].map(n => `<option value="${esc(n)}">`).join('');
    }
    else if (b.dataset.managecats !== undefined) catsDialog(() => { if (!allCatsFull().includes(v.cat)) v.cat = defCat(v.type); draw(); });
    else if (b.dataset.newcat !== undefined) { v.adding = true; draw(); const n = $('[data-newname]', body); if (n) n.focus(); }
    else if (b.dataset.addcat !== undefined) {
      const name = addCat($('[data-newname]', body).value); if (!name) return;
      v.cat = name; v.adding = false; draw();
    }
  });
  draw();
  if (!old) { const a = $('[data-k=amount]', body); if (a) a.focus(); }
}

function noteDialog(day) {
  sheet({
    title: `Ghi chú ${dayLabel(day).toLowerCase()} (${fmtDate(day)})`,
    body: `<label class="fld"><span>Điều đặc biệt / cần nhớ về tài chính trong ngày</span><textarea data-k="note" maxlength="1000" rows="4" placeholder="VD: nhận lương, chi lớn để sửa xe...">${esc(S.notes[day] || '')}</textarea></label>`,
    actions: [cancel, { label: 'Lưu', kind: 'primary', fn: el => { setNote(day, values(el).note); render(); } }],
  });
}

/* Thêm / sửa gia hạn phần mềm.
   "Đã mua rồi": chỉ nhập ngày gia hạn tiếp theo, chưa tính vào số tiền phải trả cho tới ngày đó.
   "Chưa mua": ngày thanh toán lần đầu, tính là một khoản phải trả. */
function subDialog(s) {
  const t0 = today();
  const v = {
    bought: s ? s.bought !== false : true, period: s ? s.period : 1, custom: s && ![0, 1, 3, 6, 12].includes(s.period), touched: !!s,
    name: s ? s.name : '', amount: s ? s.amount : 0, day: s ? s.nextDay : t0, cat: s && s.cat ? s.cat : 'Công việc',
  };
  const defDay = () => (v.bought ? addMonths(t0, v.period || 1) : t0);
  if (!s) v.day = defDay();
  const rec = sheet({
    title: s ? 'Sửa khoản định kỳ' : 'Thêm gia hạn / chi định kỳ',
    actions: [cancel, {
      label: 'Lưu', kind: 'primary', fn: () => {
        if (!v.name.trim()) { toast('Hãy nhập tên phần mềm'); return false; }
        if (!(+v.amount > 0)) { toast('Hãy nhập số tiền'); return false; }
        if (v.custom && !(v.period >= 1)) { toast('Hãy nhập số tháng của chu kỳ'); return false; }
        saveSub({ id: s && s.id, name: v.name.trim(), amount: +v.amount, period: v.period, nextDay: fromIso(v.day) ?? t0, bought: v.bought, cat: v.cat });
      },
    }],
  });
  const body = $('.sbody', rec.el);
  const hint = () => {
    const d = fromIso(v.day) ?? t0;
    if (v.bought) return d <= t0 ? 'Ngày này đã qua hoặc là hôm nay, nên khoản này sẽ được tính là cần gia hạn ngay.' : 'Đã trả kỳ này rồi nên chưa tính vào số tiền phải trả. Đến ngày này mới tính.';
    return 'Chưa trả: tính là một khoản phải trả vào ngày này, trừ vào tiền còn lại khi dự báo.';
  };
  const draw = () => {
    body.innerHTML = `${textField('name', 'Tên (phần mềm, tiền nhà, wifi...)', v.name, 'VD: CapCut, tiền nhà')}${moneyField('amount', 'Số tiền mỗi lần', v.amount)}
      <label class="fld"><span>Danh mục khi ghi chi</span><select data-k="cat">${withCur(allCats(), v.cat).map(c => `<option ${c === v.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
      <div><div class="lbl" style="margin-bottom:0.375rem">Tình trạng</div><div class="seg" style="margin:0"><button class="${v.bought ? 'on' : ''}" data-bought="1">Đã trả rồi</button><button class="${v.bought ? '' : 'on'}" data-bought="0">Chưa trả</button></div></div>
      <div><div class="lbl" style="margin-bottom:0.5rem">Chu kỳ gia hạn</div><div class="chips wrap">${[1, 3, 6, 12].map(n => `<button class="chip ${!v.custom && v.period === n ? 'on' : ''}" data-p="${n}">${n === 12 ? '1 năm' : n + ' tháng'}</button>`).join('')}<button class="chip ${v.custom ? 'on' : ''}" data-p="x">Khác</button><button class="chip ${!v.custom && v.period === 0 ? 'on' : ''}" data-p="0">Một lần</button></div>
        ${v.custom ? `<label class="fld" style="margin-top:0.625rem"><span>Số tháng mỗi chu kỳ</span><input data-k="cper" inputmode="numeric" autocomplete="off" placeholder="VD: 2" value="${v.period || ''}"></label>` : ''}</div>
      ${dateField('day', v.bought ? 'Gia hạn tiếp theo vào ngày' : (v.period === 0 ? 'Thanh toán vào ngày' : 'Thanh toán lần đầu vào ngày'), fromIso(v.day) ?? t0)}
      <div class="muted" id="shint">${hint()}</div>
      ${s ? '<button class="btn ghost" data-renew>Ghi nhận đã gia hạn…</button><button class="link danger" data-del style="align-self:flex-start">Xóa phần mềm này</button>' : ''}`;
    const del = $('[data-del]', body);
    if (del) del.onclick = () => confirmDlg(`Xóa "${s.name}"?`, 'Phần mềm này sẽ bị xóa khỏi danh sách gia hạn. Các khoản chi đã ghi vẫn được giữ.', 'Xóa', () => { commit(() => { S.subs = S.subs.filter(x => x.id !== s.id); }); rec.close(); });
    const rn = $('[data-renew]', body);
    if (rn) rn.onclick = () => renewDialog(S.subs.find(x => x.id === s.id), rec);
  };
  body.addEventListener('input', e => {
    const t = e.target, k = t.dataset && t.dataset.k; if (!k) return;
    if (k === 'amount') v.amount = numD(t.value) || 0;
    else if (k === 'cper') { t.value = digits(t.value).slice(0, 3); v.period = Math.min(120, +t.value || 0); if (!v.touched) { v.day = isoOf(defDay()); const d = $('[data-k=day]', body); if (d) setDateVal(d, v.day); $('#shint', body).textContent = hint(); } }
    else v[k] = t.value;
  });
  body.addEventListener('change', e => {
    const k = e.target.dataset && e.target.dataset.k;
    if (k === 'day') { v.day = e.target.value; v.touched = true; $('#shint', body).textContent = hint(); }
  });
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-bought],[data-p]'); if (!b) return;
    if (b.dataset.bought !== undefined) v.bought = b.dataset.bought === '1';
    else if (b.dataset.p === 'x') { v.custom = true; v.period = v.period > 0 && ![1, 3, 6, 12].includes(v.period) ? v.period : 0; }
    else { v.custom = false; v.period = +b.dataset.p; }
    if (!v.touched) v.day = isoOf(defDay());
    draw();
    const c = $('[data-k=cper]', body); if (c && b.dataset.p === 'x') c.focus();
  });
  v.day = typeof v.day === 'number' ? isoOf(v.day) : v.day;
  draw();
  if (!s) { const n = $('[data-k=name]', body); if (n) n.focus(); }
}

/* Ghi nhận một lần gia hạn: có thể trừ tiền từ tài khoản. */
function renewDialog(s, parent) {
  if (!s) return;
  const cand = S.accounts.filter(a => a.include).sort((a, b) => b.balance - a.balance);
  const first = cand.find(a => a.balance >= s.amount) || cand[0] || S.accounts[0];
  const sel = first ? first.id : null;
  const cats = withCur(allCats(), s.cat || 'Công việc');
  sheet({
    title: `Gia hạn ${s.name}`,
    body: moneyField('amount', 'Số tiền lần này', s.amount) + dateField('day', 'Ngày thanh toán', today()) +
      (S.accounts.length ? `<div><div class="lbl" style="margin-bottom:0.25rem">Trừ từ tài khoản (ghi vào Thu chi)</div>
        ${S.accounts.map(a => `<label class="opt"><input type="radio" name="rpay" value="${a.id}" ${a.id === sel ? 'checked' : ''}><span class="grow">${esc(a.name)}<span class="muted"> • ${money(a.balance)}</span></span></label>`).join('')}
        <label class="opt"><input type="radio" name="rpay" value="" ${sel == null ? 'checked' : ''}><span class="grow">Không trừ vào tài khoản nào</span></label></div>
        <label class="fld"><span>Danh mục chi</span><select data-k="cat">${cats.map(c => `<option ${c === (s.cat || 'Công việc') ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>` : '') +
      '<div class="muted" id="rnext"></div><div class="err" id="rerr"></div>',
    onMount: el => {
      const upd = () => {
        const d = fromIso($('[data-k=day]', el).value) ?? today(), n = nextRenewal(s, d);
        $('#rnext', el).textContent = n == null ? 'Đây là khoản một lần, sau khi ghi nhận sẽ được xóa khỏi danh sách.' : `Lần gia hạn tiếp theo: ${fmtDate(n)}.`;
        const r = $('input[name=rpay]:checked', el), a = r && r.value ? acc(+r.value) : null, amt = numD($('[data-k=amount]', el).value) || 0;
        $('#rerr', el).textContent = a && a.balance < amt ? 'Số dư tài khoản này không đủ, sau khi trừ sẽ bị âm.' : '';
      };
      el.addEventListener('input', upd); el.addEventListener('change', upd); upd();
    },
    actions: [cancel, {
      label: 'Xác nhận', kind: 'primary', fn: el => {
        const v = values(el), r = $('input[name=rpay]:checked', el);
        renewSub(s, { amount: +v.amount || 0, day: fromIso(v.day) ?? today(), accId: r && r.value ? +r.value : null, cat: v.cat || 'Công việc' });
        if (parent) parent.close();
        toast('Đã ghi nhận gia hạn');
      },
    }],
  });
}

function saveIncome(s) { commit(() => { if (!s.id) { s.id = nid(); S.incomes.push(s); } else Object.assign(S.incomes.find(x => x.id === s.id), s); }); }
function incomeDialog(s) {
  const t0 = today();
  const v = { name: s ? s.name : '', amount: s ? s.amount : 0, period: s ? s.period : 1, custom: !!s && ![0, 1, 3, 6, 12].includes(s.period), day: isoOf(s ? s.nextDay : addMonths(t0, 1)) };
  const rec = sheet({
    title: s ? 'Sửa thu nhập dự kiến' : 'Thêm thu nhập dự kiến',
    actions: [cancel, {
      label: 'Lưu', kind: 'primary', fn: () => {
        if (!v.name.trim()) { toast('Hãy nhập tên khoản thu'); return false; }
        if (!(+v.amount > 0)) { toast('Hãy nhập số tiền'); return false; }
        if (v.custom && !(v.period >= 1)) { toast('Hãy nhập số tháng của chu kỳ'); return false; }
        saveIncome({ id: s && s.id, name: v.name.trim(), amount: +v.amount, period: v.period, nextDay: fromIso(v.day) ?? t0 });
      },
    }],
  });
  const body = $('.sbody', rec.el);
  const draw = () => {
    body.innerHTML = `${textField('name', 'Tên khoản thu', v.name, 'VD: Lương, freelance')}${moneyField('amount', 'Số tiền mỗi lần', v.amount)}
      <div><div class="lbl" style="margin-bottom:0.5rem">Lặp lại</div><div class="chips wrap">${[1, 3, 6, 12].map(n => `<button class="chip ${!v.custom && v.period === n ? 'on' : ''}" data-p="${n}">${n === 12 ? 'Mỗi năm' : n === 1 ? 'Mỗi tháng' : 'Mỗi ' + n + ' tháng'}</button>`).join('')}<button class="chip ${v.custom ? 'on' : ''}" data-p="x">Khác</button><button class="chip ${!v.custom && v.period === 0 ? 'on' : ''}" data-p="0">Một lần</button></div>
        ${v.custom ? `<label class="fld" style="margin-top:0.625rem"><span>Số tháng mỗi chu kỳ</span><input data-k="cper" inputmode="numeric" autocomplete="off" placeholder="VD: 2" value="${v.period || ''}"></label>` : ''}</div>
      ${dateField('day', 'Lần nhận tiếp theo vào ngày', fromIso(v.day) ?? t0)}
      <div class="muted">App chỉ tính các lần nhận từ hôm nay trở đi khi bật công tắc trong Dự báo.</div>
      ${s ? '<button class="link danger" data-del style="align-self:flex-start">Xóa khoản thu này</button>' : ''}`;
    const del = $('[data-del]', body);
    if (del) del.onclick = () => confirmDlg(`Xóa "${s.name}"?`, 'Khoản thu này sẽ bị xóa khỏi dự báo.', 'Xóa', () => { commit(() => { S.incomes = S.incomes.filter(x => x.id !== s.id); }); rec.close(); });
  };
  body.addEventListener('input', e => {
    const t = e.target, k = t.dataset && t.dataset.k; if (!k) return;
    if (k === 'amount') v.amount = numD(t.value) || 0;
    else if (k === 'cper') { t.value = digits(t.value).slice(0, 3); v.period = Math.min(120, +t.value || 0); }
    else v[k] = t.value;
  });
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    if (b.dataset.p === 'x') { v.custom = true; v.period = v.period > 0 && ![1, 3, 6, 12].includes(v.period) ? v.period : 0; } else { v.custom = false; v.period = +b.dataset.p; }
    draw(); const c = $('[data-k=cper]', body); if (c && b.dataset.p === 'x') c.focus();
  });
  draw();
  if (!s) { const n = $('[data-k=name]', body); if (n) n.focus(); }
}

/* Sao lưu / khôi phục bằng file JSON. */
function exportData() {
  S.meta.lastBackup = Date.now(); save();
  const blob = new Blob([JSON.stringify({ app: 'mymoney', exported: Date.now(), data: S })], { type: 'application/json' });
  const a = document.createElement('a'), p = parts(today());
  a.href = URL.createObjectURL(blob); a.download = `sao-luu-tai-chinh-${p.y}-${pad(p.m)}-${pad(p.d)}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 15000);
  rev++; render(); toast('Đã tạo file sao lưu, hãy giữ ở nơi an toàn');
}
async function importFile(file) {
  if (!file) return;
  if (file.size > 30e6) { toast('File quá lớn'); return; }
  let o; try { o = JSON.parse(await file.text()); } catch (e) { toast('Không đọc được file này (không phải bản sao lưu của ứng dụng)'); return; }
  const d = o && o.data ? o.data : o, err = validateData(d);
  if (err) { toast(err); return; }
  const n = migrate(JSON.parse(JSON.stringify(d)));
  sheet({
    title: 'Khôi phục từ file?',
    body: `<p>File có <b>${n.accounts.length} tài khoản, ${n.debts.length} khoản nợ, ${n.txns.length} giao dịch, ${n.subs.length} gia hạn</b>.</p><p>Dữ liệu hiện tại (${S.accounts.length} tài khoản, ${S.debts.length} khoản nợ, ${S.txns.length} giao dịch) sẽ bị <b>thay thế hoàn toàn</b>. Nếu cần, hãy sao lưu bản hiện tại trước.</p>`,
    actions: [cancel, { label: 'Khôi phục', kind: 'danger', fn: () => { S = n; rev++; ui.open = new Set(); ui.openInit = false; ui.subsInit = false; ui.charInit = false; save(); render(); toast('Đã khôi phục dữ liệu'); } }],
  });
}

/* Xóa toàn bộ dữ liệu: hai bước, bước hai phải gõ chữ XOA. */
function wipeFlow() {
  const info = `${S.accounts.length} tài khoản, ${S.debts.length} khoản nợ, ${S.txns.length} giao dịch, ${S.subs.length} gia hạn`;
  sheet({
    title: 'Xóa toàn bộ dữ liệu?',
    body: `<p>Bạn sắp xóa <b>${esc(info)}</b> cùng mọi ghi chú. Việc này <b>không thể hoàn tác</b>. Nếu cần giữ lại, hãy bấm "Sao lưu" trước (ở ngay phía trên nút xóa).</p>`,
    actions: [{ label: 'Giữ lại dữ liệu', kind: 'primary' }, {
      label: 'Tiếp tục', kind: 'danger', fn: () => {
        sheet({
          title: 'Xác nhận lần cuối',
          body: '<label class="fld"><span>Gõ chữ <b>XOA</b> để xác nhận xóa vĩnh viễn</span><input data-k="c" autocomplete="off" autocapitalize="characters" placeholder="XOA"></label>',
          onMount: (el, rec) => {
            const b = rec.acts[1].btn; b.disabled = true;
            $('[data-k=c]', el).addEventListener('input', e => { b.disabled = e.target.value.trim().toUpperCase() !== 'XOA'; });
          },
          actions: [{ label: 'Hủy', kind: 'primary' }, { label: 'Xóa vĩnh viễn', kind: 'danger', fn: () => { S = empty(); ui.open = new Set(); ui.subsInit = false; ui.openInit = false; commit(); toast('Đã xóa toàn bộ dữ liệu'); } }],
        });
      },
    }],
  });
}

/* ====================== Màn hình ====================== */
const ui = { tab: 'dash', debtMode: 'period', open: new Set(), openInit: false, range: 'day', anchor: today(), limit: 60, fcMonths: 3, today: today(), subsInit: false, charInit: false, search: false, q: '', qcat: '', quick: [] };
const kv = (l, v, cls = '') => `<div class="kv"><span>${l}</span><b class="${cls}">${v}</b></div>`;
const CHEV = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

function dayStats(s, e) {
  let inc = 0, exp = 0, debt = 0, credit = 0;
  for (const t of S.txns) {
    if (t.day < s || t.day > e) continue;
    if (t.type === 'INCOME') inc += t.amount;
    else if (t.type === 'EXPENSE') { exp += t.amount; if (t.viaDebt != null) credit += t.amount; }
    else if (t.type === 'DEBT_PAY') debt += t.amount;
  }
  return { inc, exp, debt, credit };
}

/* "Cần làm": khoản nợ đến hạn trong 3 ngày (hoặc quá hạn), gia hạn sắp đến, nhắc sao lưu; có nút xử lý nhanh. */
function needBackup() {
  const m = S.meta, now = Date.now(), has = S.accounts.length + S.debts.length + S.txns.length >= 3;
  if (!has || (m.snooze && now < m.snooze)) return false;
  return m.lastBackup ? now - m.lastBackup > 30 * 864e5 : now - (m.created || now) > 7 * 864e5;
}
function todoItems() {
  const t0 = today(), items = [], by = new Map();
  unpaidIns().forEach(i => { if (i.day - t0 <= 3) { const e = by.get(i.day) || { kind: 'debt', day: i.day, total: 0, n: 0 }; e.total += remOf(i); e.n++; by.set(i.day, e); } });
  [...by.values()].sort((a, b) => a.day - b.day).forEach(e => items.push(e));
  S.subs.filter(x => x.nextDay - t0 <= 3).sort((a, b) => a.nextDay - b.nextDay).forEach(x => items.push({ kind: 'sub', s: x }));
  if (needBackup()) items.push({ kind: 'backup' });
  return items;
}
function todoCard(items) {
  const row = it => {
    if (it.kind === 'debt') return `<div class="line"><div class="lmain"><span class="lname">Trả nợ ${dt(it.day)}</span><span class="lsub ${it.day < today() ? 'neg' : ''}"><b>${money(it.total)}</b> • ${it.n} khoản • ${dueLabel(it.day).toLowerCase()}</span></div><button class="pay" data-act="payDay" data-day="${it.day}">Trả</button></div>`;
    if (it.kind === 'sub') return `<div class="line"><div class="lmain"><span class="lname">${esc(it.s.name)}</span><span class="lsub ${it.s.nextDay < today() ? 'neg' : ''}"><b>${money(it.s.amount)}</b> • ${it.s.bought === false ? 'cần thanh toán' : 'gia hạn'} • ${dueLabel(it.s.nextDay).toLowerCase()}</span></div><button class="pay" data-act="renewSub" data-id="${it.s.id}">Gia hạn</button></div>`;
    return `<div class="line"><div class="lmain"><span class="lname">Sao lưu dữ liệu</span><span class="lsub">${S.meta.lastBackup ? 'Đã hơn 30 ngày chưa sao lưu' : 'Bạn chưa sao lưu lần nào'}</span></div><button class="pay soft" data-act="snooze">Để sau</button><button class="pay" data-act="backup">Sao lưu</button></div>`;
  };
  const urgent = items.some(i => i.kind !== 'backup');
  return `<section class="card todo ${urgent ? '' : 'calm'}"><h3>Cần làm</h3>${items.map(row).join('')}</section>`;
}
/* Thẻ "Gia hạn phần mềm" nằm ngay Tổng quan để luôn thấy. */
function subLine(s) {
  const d = s.nextDay - today(), near = d <= 30;
  return `<div class="line"><button class="lmain" data-act="editSub" data-id="${s.id}"><span class="lname">${esc(s.name)}</span><span class="lsub ${d < 0 ? 'neg' : ''}">${dt(s.nextDay)} • ${dueLabel(s.nextDay)} • ${perLabel(s.period)}${s.bought === false ? ' • chưa trả' : ''}</span></button><span class="lamt">${money(s.amount)}</span><button class="pay ${near ? '' : 'soft'}" data-act="renewSub" data-id="${s.id}" aria-label="Gia hạn ${esc(s.name)}">Gia hạn</button></div>`;
}
function subsCard() {
  if (!S.subs.length) {
    return `<section class="card between"><div><b>Gia hạn & chi định kỳ</b><span class="muted" style="display:block">Phần mềm, tiền nhà, wifi... chưa có mục nào</span></div><button class="btn sm ghost" data-act="addSub">+ Thêm</button></section>`;
  }
  if (!ui.subsInit) { ui.subsInit = true; ui.open.add('subs'); }
  const list = S.subs.slice().sort((a, b) => a.nextDay - b.nextDay), n = list[0], d = n.nextDay - today();
  const pm = sum(S.subs, s => (s.period ? s.amount / s.period : 0)), soon = list.filter(s => s.nextDay - today() <= 30);
  const head = `<div class="top"><div class="grow"><div class="t1">Gia hạn & chi định kỳ</div><div class="t2 ${d < 0 ? 'neg' : ''}">${list.length} khoản • ${soon.length ? `${soon.length} sắp đến hạn` : 'gần nhất ' + dueLabel(n.nextDay).toLowerCase()}</div></div>${soon.length ? `<div class="tot">${money(sum(soon, x => x.amount))}</div>` : ''}${CHEV}</div>`;
  const body = list.map(subLine).join('') + `<div class="pfoot"><button class="btn ghost" data-act="addSub">+ Thêm khoản định kỳ</button></div>` +
    (pm ? `<p class="muted" style="margin-top:0.5rem">Các khoản lặp lại quy ra khoảng ${money(Math.round(pm))} mỗi tháng.</p>` : '');
  return pcard('subs', soon.length ? 'next' : '', head, body);
}
function dashBudget() {
  const t0 = today(), bs = budgetStats(monthStart(t0), monthEnd(t0)); if (!bs.length) return '';
  const tb = sum(bs, x => x.budget), ts = sum(bs, x => x.spent), pct = Math.round(ts / tb * 100), hot = bs.filter(x => x.pct >= 80).slice(0, 3);
  return `<button class="item" data-act="goBudget" style="margin-bottom:0.75rem;flex-direction:column;align-items:stretch;gap:0.375rem"><span class="between"><b>Ngân sách tháng này</b><span class="${pct > 100 ? 'neg' : 'muted'}">${pct}%</span></span><span class="bar bud ${pct > 100 ? 'over' : pct >= 80 ? 'warn' : ''}"><i style="width:${Math.min(100, Math.max(2, pct))}%"></i></span><span class="muted">Đã chi ${money(ts)} / ${money(tb)}${hot.length ? ' • ' + hot.map(x => `${esc(x.cat)} ${x.pct}%`).join(', ') : ''}</span></button>`;
}
function viewDash() {
  const m = totalMoney(), rem = totalRem(), nx = nextDue(), sf = shortfall(m), fd = freeDay(), t0 = today();
  let h = `<header class="hdr"><h1>Tổng quan</h1></header>
  <section class="card hero"><span class="lbl">Tổng tiền</span><div class="big">${money(m)}</div>
    <div class="two"><div><span class="lbl">Nợ còn lại</span><b>${money(rem)}</b></div><div><span class="lbl">Tiền ròng (tiền − nợ)</span><b class="${m - rem < 0 ? 'neg' : ''}">${money(m - rem)}</b></div></div></section>`;
  if (!S.accounts.length && !S.debts.length && !S.txns.length) {
    h += `<section class="card"><div class="empty"><b>Chào mừng</b>Bắt đầu bằng cách thêm tài khoản (ví, ngân hàng) với số dư hiện tại, sau đó thêm các khoản nợ nếu có.</div>
      <button class="btn block" data-act="addAcc">+ Thêm tài khoản</button><button class="btn ghost block" style="margin-top:0.5rem" data-act="addDebt">+ Thêm khoản nợ</button></section>`;
  }
  if (sf) h += `<section class="card warn"><b>Có nguy cơ thiếu tiền</b><p style="margin-top:0.375rem">Đến ngày ${fmtDate(sf.day)}, tổng nợ cộng dồn ${money(sf.cum)} vượt tiền đang có ${money(m)}, thiếu ${money(sf.short)} (chưa tính thu nhập sắp tới).</p></section>`;
  const todo = todoItems(); let L = '', R = ''; // cột trái (việc cần làm, kế hoạch) và cột phải (tài khoản, ngân sách)
  if (todo.length) L += todoCard(todo);
  if (nx && nx.day - t0 > 3) {
    const over = nx.day < t0;
    L += `<section class="card ${over ? 'warn' : ''}"><div class="between"><div><span class="lbl">Kỳ trả tiếp theo</span><b style="font-size:1.125rem">${fmtDate(nx.day)}</b><span class="${over ? 'neg' : 'muted'}" style="display:block">${dueLabel(nx.day)}</span></div><b class="nw" style="font-size:1.25rem">${money(nx.total)}</b></div>
      <div style="margin:0.625rem 0 0.75rem">${nx.items.map(i => kv(esc(debtName(i.debtId)), money(remOf(i)))).join('')}</div>
      <button class="btn block" data-act="payDay" data-day="${nx.day}">Trả kỳ này</button></section>`;
  }
  R += subsCard(); R += dashBudget(); L += charityCard();
  if (fd != null) {
    const mo = monthsBetween(t0, fd);
    R += `<section class="card between"><div><span class="lbl">Dự kiến hết nợ</span><b>${fmtDate(fd)}</b></div><span class="muted">${mo <= 0 ? 'trong tháng này' : `còn khoảng ${mo} tháng`}</span></section>`;
  }
  const ts = dayStats(t0, t0);
  if (S.accounts.length) R += `<button class="item" data-act="goToday" style="margin-bottom:0.75rem"><span class="grow"><span class="lbl">Hôm nay</span><b class="${ts.inc > 0 ? 'pos' : ''}">${sg(ts.inc, '+')}</b> <span class="muted">thu</span> &nbsp; <b class="${ts.exp > 0 ? 'neg' : ''}">${sg(ts.exp, '-')}</b> <span class="muted">chi</span></span><span class="muted">Xem ›</span></button>`;
  R += `<div class="sec"><h2>Tài khoản</h2><button class="link" data-act="addAcc">+ Thêm</button></div><div class="list">` +
    S.accounts.map(a => `<button class="item" data-act="editAcc" data-id="${a.id}"><span class="grow">${esc(a.name)}${a.include ? '' : '<span class="muted" style="display:block">Không tính vào tổng</span>'}</span><span class="amt ${a.balance < 0 ? 'neg' : ''}">${money(a.balance)}</span></button>`).join('') + '</div>';
  return h + `<div class="dcols"><div class="dcol">${L}</div><div class="dcol">${R}</div></div>`;
}

/* ====================== Danh mục: thêm / sửa tên / xóa / ẩn ====================== */
const MAXCAT = 24;
function cleanCat(s) { return String(s || '').replace(/\s+/g, ' ').trim().slice(0, MAXCAT); }
/* Thêm danh mục mới. Nếu trùng tên (không phân biệt hoa thường, dấu) thì dùng lại / hiện lại danh mục đó. Trả về tên chuẩn. */
function addCat(raw) {
  const name = cleanCat(raw);
  if (!name) { toast('Hãy nhập tên danh mục'); return ''; }
  const hit = allCatsFull().find(c => norm(c) === norm(name));
  if (hit) {
    if (S.hiddenCats.includes(hit)) { commit(() => { S.hiddenCats = S.hiddenCats.filter(c => c !== hit); }); toast(`Đã hiện lại "${hit}"`); }
    return hit;
  }
  commit(() => { S.cats.push(name); });
  return name;
}
function renameCat(oldName, raw) {
  const name = cleanCat(raw);
  if (!name) return 'Hãy nhập tên danh mục';
  if (name === oldName) return '';
  if (allCatsFull().some(c => c !== oldName && norm(c) === norm(name))) return 'Đã có danh mục tên này';
  commit(() => {
    S.cats = S.cats.map(c => (c === oldName ? name : c));
    S.txns.forEach(t => { if (t.cat === oldName) t.cat = name; });
    S.subs.forEach(s => { if (s.cat === oldName) s.cat = name; });
    if (S.budgets[oldName] != null) { S.budgets[name] = S.budgets[oldName]; delete S.budgets[oldName]; }
    Object.keys(S.last).forEach(k => { if (S.last[k] === oldName) S.last[k] = name; });
    S.hideQuick = S.hideQuick.map(k => k); // khóa gợi ý cũ tự hết hiệu lực, không cần xử lý thêm
  });
  return '';
}
/* Xóa danh mục tự tạo: giao dịch và khoản định kỳ đang dùng chuyển sang "Khác"; trả về hàm hoàn tác. */
function deleteCat(c) {
  const tx = S.txns.filter(t => t.cat === c).map(t => t.id), sb = S.subs.filter(s => s.cat === c).map(s => s.id);
  const bud = S.budgets[c], lastKeys = Object.keys(S.last).filter(k => S.last[k] === c), idx = S.cats.indexOf(c);
  commit(() => {
    S.cats = S.cats.filter(x => x !== c);
    S.txns.forEach(t => { if (t.cat === c) t.cat = 'Khác'; });
    S.subs.forEach(s => { if (s.cat === c) s.cat = 'Khác'; });
    delete S.budgets[c];
    lastKeys.forEach(k => { delete S.last[k]; });
  });
  return () => commit(() => {
    if (!S.cats.includes(c)) S.cats.splice(Math.min(idx, S.cats.length), 0, c);
    const tset = new Set(tx), sset = new Set(sb);
    S.txns.forEach(t => { if (tset.has(t.id)) t.cat = c; });
    S.subs.forEach(s => { if (sset.has(s.id)) s.cat = c; });
    if (bud != null) S.budgets[c] = bud;
    lastKeys.forEach(k => { S.last[k] = c; });
  });
}
function catsDialog(onDone) {
  const rec = sheet({ title: 'Danh mục & gợi ý', actions: [{ label: 'Xong', kind: 'primary' }] });
  rec.onClose = () => { if (onDone) onDone(); };
  const body = $('.sbody', rec.el);
  const qLabel = q => `${q.type === 'INCOME' ? 'Thu' : 'Chi'} • ${esc(q.note || q.cat)} • ${money(q.amount)}`;
  const draw = () => {
    const top = body.scrollTop, cnt = new Map();
    for (const t of S.txns) cnt.set(t.cat, (cnt.get(t.cat) || 0) + 1);
    const row = c => {
      const custom = S.cats.includes(c), hidden = S.hiddenCats.includes(c), n = cnt.get(c) || 0;
      const act = custom ? `<button class="pay soft" data-ren="${esc(c)}">Sửa tên</button><button class="pay soft dng" data-delc="${esc(c)}">Xóa</button>`
        : c === 'Khác' ? '<span class="muted">luôn có</span>' : `<button class="pay soft" data-hide="${esc(c)}">${hidden ? 'Hiện' : 'Ẩn'}</button>`;
      return `<div class="line ${hidden ? 'dim' : ''}"><div class="lmain"><span class="lname">${esc(c)}</span><span class="lsub">${n ? n + ' giao dịch' : 'chưa dùng'}${hidden ? ' • đang ẩn' : ''}${custom ? '' : ' • có sẵn'}</span></div>${act}</div>`;
    };
    const ql = quickAll().slice(0, 12);
    body.innerHTML = `<div class="muted">Danh mục tự tạo có thể đổi tên hoặc xóa (giao dịch cũ chuyển sang "Khác"). Danh mục có sẵn có thể ẩn đi cho gọn, giao dịch cũ vẫn giữ nguyên.</div>
      <div>${allCatsFull().map(row).join('')}</div>
      <div class="row" style="gap:0.5rem"><input class="fld" data-newcat-in maxlength="${MAXCAT}" placeholder="Tên danh mục mới" style="flex:1;min-width:0;min-height:2.375rem;border:1px solid var(--line2);border-radius:0.5rem;padding:0 0.75rem;font:inherit;background:var(--surface);color:inherit"><button class="btn sm" data-addc>+ Thêm</button></div>
      <div class="sec" style="margin:0.5rem 0 0"><h2>Gợi ý ghi nhanh</h2></div>
      <div class="muted">Các khoản bạn hay lặp lại sẽ hiện thành nút ghi nhanh ở Thu chi. Ẩn những gợi ý bạn không muốn thấy.</div>
      ${ql.length ? `<div>${ql.map(q => { const k = quickKey(q), h = S.hideQuick.includes(k); return `<div class="line ${h ? 'dim' : ''}"><div class="lmain"><span class="lname">${qLabel(q)}</span><span class="lsub">${q.n} lần gần đây${h ? ' • đang ẩn' : ''}</span></div><button class="pay soft" data-hq="${esc(k)}">${h ? 'Hiện' : 'Ẩn'}</button></div>`; }).join('')}</div>` : '<div class="muted">Chưa có gợi ý nào (cần một khoản lặp lại từ 2 lần trong 4 tháng gần đây).</div>'}
      ${S.hideQuick.length ? '<button class="btn ghost block" data-hqall>Hiện lại tất cả gợi ý</button>' : ''}`;
    body.scrollTop = top;
  };
  const add = () => {
    const i = $('[data-newcat-in]', body), name = addCat(i.value); if (!name) return;
    draw(); toast(`Đã thêm "${name}"`);
  };
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-ren],[data-delc],[data-hide],[data-addc],[data-hq],[data-hqall]'); if (!b) return;
    if (b.dataset.addc !== undefined) add();
    else if (b.dataset.hide) { const c = b.dataset.hide; commit(() => { S.hiddenCats = S.hiddenCats.includes(c) ? S.hiddenCats.filter(x => x !== c) : [...S.hiddenCats, c]; }); draw(); }
    else if (b.dataset.hq) { const k = b.dataset.hq; commit(() => { S.hideQuick = S.hideQuick.includes(k) ? S.hideQuick.filter(x => x !== k) : [...S.hideQuick, k]; }); draw(); }
    else if (b.dataset.hqall !== undefined) { commit(() => { S.hideQuick = []; }); draw(); }
    else if (b.dataset.ren) {
      const c = b.dataset.ren; let r2;
      r2 = sheet({
        title: 'Đổi tên danh mục', body: textField('name', 'Tên mới', c, '') + '<div class="err" id="cerr"></div>',
        onMount: el => { const i = $('[data-k=name]', el); i.maxLength = MAXCAT; i.focus(); i.select(); },
        actions: [cancel, { label: 'Lưu', kind: 'primary', fn: el => { const err = renameCat(c, $('[data-k=name]', el).value); if (err) { $('#cerr', el).textContent = err; return false; } toast('Đã đổi tên'); } }],
      });
    }
    else if (b.dataset.delc) {
      const c = b.dataset.delc, n = S.txns.filter(t => t.cat === c).length, m = S.subs.filter(s => s.cat === c).length;
      confirmDlg(`Xóa danh mục "${c}"?`, `${n ? `${n} giao dịch` : 'Không có giao dịch nào'}${m ? ` và ${m} khoản định kỳ` : ''} đang dùng danh mục này sẽ chuyển sang "Khác"${S.budgets[c] ? '; ngân sách của danh mục cũng bị bỏ' : ''}. Bạn có thể hoàn tác ngay sau đó.`, 'Xóa', () => {
        const undo = deleteCat(c); toast(`Đã xóa "${c}"`, { label: 'Hoàn tác', fn: () => { undo(); } });
      });
    }
  });
  body.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-newcat-in]')) { e.preventDefault(); add(); } });
  renderHooks.add(draw); const oc = rec.onClose; rec.onClose = () => { renderHooks.delete(draw); oc(); };
  draw();
}

/* ====================== Từ thiện ====================== */
const prevK = k => (k % 100 === 1 ? (Math.floor(k / 100) - 1) * 100 + 12 : k - 1);
const pctStr = p => String(p).replace('.', ',');
let chMemo = { rev: -1 };
/* Các tài khoản dùng để tính % theo số dư: danh sách người dùng chọn (bỏ id đã xóa); chưa chọn = mọi tài khoản đang "tính vào tổng tiền". */
function chaAccIds() {
  const pick = (S.charity.accs || []).filter(id => acc(id));
  return new Set(pick.length ? pick : S.accounts.filter(a => a.include).map(a => a.id));
}
/* Gom một lượt: tiền đã góp theo tháng (khoản chi danh mục "Từ thiện"), thu nhập đã ghi theo tháng, danh sách các lần góp. */
function charityData() {
  if (chMemo.rev === rev) return chMemo;
  const map = new Map(), inc = new Map(), list = [], bal = S.charity.basis === 'balance', sel = bal ? chaAccIds() : null, flow = new Map();
  const addFlow = (day, v) => { const k = ymKey(day); flow.set(k, (flow.get(k) || 0) + v); };
  for (const t of S.txns) {
    if (bal) { // biến động số dư của các tài khoản được chọn, để dựng lại số dư các tháng đã qua
      const a = t.amount;
      if (t.type === 'INCOME') { if (sel.has(t.accId)) addFlow(t.day, a); }
      else if (t.type === 'EXPENSE' || t.type === 'DEBT_PAY') { if (sel.has(t.accId)) addFlow(t.day, -a); }
      else if (t.type === 'TRANSFER') { if (sel.has(t.accId)) addFlow(t.day, -a); if (sel.has(t.toAccId)) addFlow(t.day, a); }
    }
    if (t.type === 'EXPENSE' && t.cat === CHAR) {
      const k = ymKey(t.day), e = map.get(k) || { sum: 0, n: 0 }; e.sum += t.amount; e.n++; map.set(k, e); list.push(t);
    } else if (t.type === 'INCOME') { const k = ymKey(t.day); inc.set(k, (inc.get(k) || 0) + t.amount); }
  }
  list.sort((a, b) => b.day - a.day || b.created - a.created);
  return (chMemo = { rev, map, inc, list, flow, all: sum(list, t => t.amount) });
}
const charityGiven = k => (charityData().map.get(k) || { sum: 0 }).sum;
/* Thu nhập dự kiến của tháng k theo danh sách "Thu nhập dự kiến". Với tháng hiện tại cho phép lùi một chu kỳ
   (VD lương đã nhận 5/12 nên ngày nhận tiếp theo đã nhảy sang 5/1). */
function expIncome(k, curMonth) {
  const y = Math.floor(k / 100), m = k % 100; let tot = 0;
  for (const s of S.incomes) {
    const p = parts(s.nextDay), diff = (y - p.y) * 12 + (m - p.m), per = s.period || 0;
    if (per ? diff % per === 0 && diff >= (curMonth ? -per : 0) : diff === 0) tot += s.amount;
  }
  return tot;
}
/* Thu nhập đã ghi của tháng gần nhất (tính đến tháng này), dùng làm ước tính khi chưa có thu nhập dự kiến. */
function lastIncome() {
  const cur = ymKey(today()); let bk = 0, bv = 0;
  for (const [k, v] of charityData().inc) if (k <= cur && k > bk && v > 0) { bk = k; bv = v; }
  return bv;
}
/* Cơ sở tính mục tiêu. Tháng đã qua = thu nhập thực tế. Từ tháng này trở đi = số lớn nhất trong: thực tế, dự kiến (tab Dự báo),
   "thu nhập để tính" do người dùng tự nhập, hoặc, chỉ khi chưa có hai số sau, thu nhập tháng gần nhất đã ghi.
   src cho biết con số lấy từ đâu để giải thích cho người dùng. */
/* Số dư (các tài khoản được chọn) vào đầu tháng k, dựng ngược từ số dư hiện tại và các giao dịch từ tháng k trở đi. */
function balStart(k, curBal, flow) { let v = curBal; for (const [j, d] of flow) if (j >= k) v -= d; return v; }
function balanceBase(k) {
  const d = charityData(), cur = ymKey(today()), ids = chaAccIds();
  const curBal = sum(S.accounts.filter(a => ids.has(a.id)), a => a.balance);
  if (k > cur) return Math.max(0, curBal);
  const startB = balStart(k, curBal, d.flow), endB = k === cur ? curBal : balStart(nextK(k), curBal, d.flow);
  return Math.max(0, startB, endB); // lấy số cao hơn giữa đầu và cuối tháng để việc góp/chi không làm mục tiêu tụt xuống
}
function charityBaseInfo(k) {
  if (S.charity.basis === 'balance') { const b = balanceBase(k); return { base: b, src: b > 0 ? 'bal' : '' }; }
  const cur = ymKey(today()), act = charityData().inc.get(k) || 0;
  if (k < cur) return { base: act, src: act > 0 ? 'act' : '' };
  const exp = expIncome(k, k === cur), ref = S.charity.ref > 0 ? S.charity.ref : 0, last = ref || exp ? 0 : lastIncome(); // chỉ đoán theo tháng gần nhất khi chưa có số nào khác
  const cand = [['act', act], ['exp', exp], ['ref', ref], ['last', last]];
  let best = { base: 0, src: '' };
  for (const [src, v] of cand) if (v > best.base) best = { base: v, src };
  return best;
}
const charityBase = k => charityBaseInfo(k).base;
/* Mục tiêu từ thiện của tháng k: % thu nhập (làm tròn lên nghìn đồng), không thấp hơn mức tối thiểu nếu có đặt. */
function charityTarget(k) {
  const c = S.charity;
  if (!(c.pct > 0) && !(c.min > 0)) return { t: 0, base: 0, src: '' };
  const bi = charityBaseInfo(k), base = bi.base;
  let t = c.pct > 0 ? Math.ceil(base * Math.round(c.pct * 10) / 1e6) * 1000 : 0;
  if (c.min > 0) t = Math.max(t, c.min);
  return { t, base: c.pct > 0 ? base : 0, src: c.pct > 0 ? bi.src : '' };
}
const SRC = { bal: 'số dư tài khoản', act: 'thu nhập đã ghi', exp: 'thu nhập dự kiến', ref: 'thu nhập bạn nhập để tính', last: 'thu nhập tháng gần nhất đã ghi' };
function charityYear(y) {
  const d = charityData(), cur = ymKey(today()), months = [];
  let total = 0, n = 0, given = 0, met = 0, best = null;
  for (let m = 1; m <= 12; m++) {
    const k = y * 100 + m, e = d.map.get(k) || { sum: 0, n: 0 }, tg = charityTarget(k).t, isMet = tg > 0 && e.sum >= tg;
    const mo = { k, m, sum: e.sum, n: e.n, target: tg, met: isMet, future: k > cur };
    months.push(mo); total += e.sum; n += e.n;
    if (e.sum > 0) { given++; if (!best || e.sum > best.sum) best = mo; }
    if (isMet) met++;
  }
  return { y, months, total, n, given, met, best, avg: given ? Math.round(total / given) : 0 };
}
/* Chuỗi tháng liên tiếp có góp. Nếu tháng này chưa góp thì chuỗi tính đến tháng trước (và báo là chưa ghi tháng này). */
function charityStreak() {
  const d = charityData(), cur = ymKey(today()), done = (d.map.get(cur) || { sum: 0 }).sum > 0;
  let k = done ? cur : prevK(cur), n = 0;
  while ((d.map.get(k) || { sum: 0 }).sum > 0 && n < 2400) { n++; k = prevK(k); }
  return { n, done };
}
function charityChart(st, h) {
  const max = Math.max(1, ...st.months.map(m => m.sum)), cur = ymKey(today());
  return `<div class="cchart" role="img" aria-label="Biểu đồ số tiền từ thiện từng tháng năm ${st.y}">${st.months.map(m => `<div class="cc ${m.future ? 'out' : ''} ${m.sum > 0 ? 'g' : ''} ${m.met ? 'met' : ''} ${m.k === cur ? 'now' : ''}"><span class="v">${m.sum > 0 ? short(m.sum) : ''}</span><i style="height:${m.sum > 0 ? Math.max(6, Math.round(h * m.sum / max)) : 3}px"></i><span class="m">${m.m}</span></div>`).join('')}</div>
    <div class="cleg"><span><b class="sw g"></b>Đã góp</span><span><b class="sw met"></b>Đạt mục tiêu</span><span class="muted">Số dưới cột là tháng</span></div>`;
}
function charityProgress(k) {
  const cur = charityGiven(k), tg = charityTarget(k), t = tg.t, c = S.charity;
  if (!(t > 0)) return `<div class="muted">${cur > 0 ? `Tháng này bạn đã góp ${money(cur)}. ` : ''}${c.pct > 0 ? (c.basis === 'balance' ? `Đã chọn ${pctStr(c.pct)}% nhưng các tài khoản được chọn chưa có số dư dương.` : `Đã chọn ${pctStr(c.pct)}% nhưng chưa có thu nhập để tính. Bấm "Chi tiết" rồi nhập "Thu nhập mỗi tháng để tính".`) : 'Chưa đặt mục tiêu hàng tháng.'}</div>`;
  const pct = Math.min(100, Math.round(cur / t * 100)), done = cur >= t;
  const why = c.pct > 0 && tg.base > 0 ? `${pctStr(c.pct)}% của ${SRC[tg.src] || 'thu nhập'} ${money(tg.base)}${c.min > 0 && t === c.min && Math.ceil(tg.base * Math.round(c.pct * 10) / 1e6) * 1000 < c.min ? ' (đang dùng mức tối thiểu)' : ''}` : c.min > 0 && t === c.min ? 'mức tối thiểu bạn đặt' : '';
  return `<div class="between"><b>Tháng này</b><span class="${done ? 'pos' : 'muted'}"><b>${money(cur)}</b> / ${money(t)}</span></div>
    <div class="bar cha ${done ? 'met' : ''}"><i style="width:${Math.max(cur > 0 ? 3 : 0, pct)}%"></i></div>
    <div class="muted" style="margin-top:0.25rem">${done ? `Đã đủ mục tiêu${cur > t ? `, góp vượt ${money(cur - t)}` : ''}` : `Còn ${money(t - cur)} nữa là đủ mục tiêu`}${why ? ` • ${why}` : ''}</div>`;
}
function charityCard() {
  const c = S.charity, d = charityData(), t0 = today(), k = ymKey(t0);
  if (!d.list.length && !(c.pct > 0) && !(c.min > 0)) {
    return `<section class="card between"><div><b>Từ thiện</b><span class="muted" style="display:block">Trích một phần nhỏ thu nhập để làm việc tốt và xem mình đã góp bao nhiêu</span></div><button class="btn sm ghost" data-act="charOpen">Thiết lập</button></section>`;
  }
  if (!ui.charInit) { ui.charInit = true; ui.open.add('charity'); }
  const cur = charityGiven(k), tg = charityTarget(k).t, y = parts(t0).y, st = charityYear(y), sk = charityStreak();
  const t2 = tg > 0 ? `Tháng này ${short(cur)} / ${short(tg)}${cur >= tg ? ' ✓' : ''}` : cur > 0 ? `Tháng này đã góp ${short(cur)}` : c.pct > 0 ? `Mục tiêu ${pctStr(c.pct)}% • ${c.basis === 'balance' ? 'chưa có số dư' : 'cần nhập thu nhập'}` : 'Tháng này chưa ghi nhận';
  const head = `<div class="top"><div class="grow"><div class="t1">Từ thiện</div><div class="t2">${t2}</div></div>${st.total > 0 ? `<div class="tot">${short(st.total)}</div>` : ''}${CHEV}</div>`;
  const body = `<div style="padding-top:0.625rem">${charityProgress(k)}</div>${charityChart(st, 56)}
    <p class="muted" style="margin:0.125rem 0 0">${st.total > 0 ? `Năm ${y}: đã góp <b>${money(st.total)}</b> qua ${st.given} tháng` : `Năm ${y} chưa ghi nhận khoản nào`}${sk.n > 0 ? ` • chuỗi ${sk.n} tháng${sk.done ? '' : ' (chưa ghi tháng này)'}` : ''}</p>
    <div class="pfoot"><button class="btn" data-act="charGive">+ Ghi nhận</button><button class="btn ghost" data-act="charOpen">Chi tiết</button></div>`;
  return pcard('charity', '', head, body);
}
/* Ghi nhận một lần đóng góp: là khoản chi thường (danh mục Từ thiện) nên trừ tài khoản, sửa/xóa được như mọi giao dịch. */
function charityGive() {
  if (!S.accounts.length) { toast('Hãy thêm ít nhất một tài khoản ở tab Tổng quan trước'); return; }
  const k = ymKey(today()), left = Math.max(0, charityTarget(k).t - charityGiven(k)), d = charityData();
  const lastAcc = d.list.length && acc(d.list[0].accId) ? d.list[0].accId : S.accounts[0].id;
  const v = { amount: 0, note: '', acc: lastAcc, day: isoOf(today()) };
  const notes = [...new Set(d.list.map(t => t.note).filter(Boolean))].slice(0, 30);
  const rec = sheet({
    title: 'Ghi nhận đóng góp',
    actions: [cancel, {
      label: 'Lưu', kind: 'primary', fn: () => {
        const amount = +v.amount || 0;
        if (amount <= 0) { toast('Hãy nhập số tiền'); return false; }
        const t = { type: 'EXPENSE', amount, accId: +v.acc, toAccId: null, cat: CHAR, note: v.note.trim().slice(0, MAXNOTE), day: fromIso(v.day) ?? today(), insId: null };
        saveTxn(null, t, true);
        toast(`Cảm ơn bạn. Đã ghi nhận ${money(amount)}`, { label: 'Hoàn tác', fn: () => deleteTxn(t) });
      },
    }],
  });
  const body = $('.sbody', rec.el);
  body.innerHTML = `${moneyField('amount', 'Số tiền', 0)}
    ${left > 0 ? `<div class="chips wrap"><button class="chip" data-fill="${left}">Đủ mục tiêu tháng này (${money(left)})</button></div>` : ''}
    <label class="fld"><span>Góp cho ai / việc gì (tùy chọn)</span><input data-k="note" maxlength="200" list="cnl" autocomplete="off" placeholder="VD: Quỹ trẻ em, giúp bạn A" value=""><datalist id="cnl">${notes.map(n => `<option value="${esc(n)}">`).join('')}</datalist></label>
    ${dateField('day', 'Ngày', today())}
    <label class="fld"><span>Trừ từ tài khoản</span><select data-k="acc">${accOptions(+v.acc)}</select></label>`;
  body.addEventListener('input', e => { const t = e.target, k2 = t.dataset && t.dataset.k; if (k2) v[k2] = k2 === 'amount' ? numD(t.value) || 0 : t.value; });
  body.addEventListener('change', e => { const k2 = e.target.dataset && e.target.dataset.k; if (k2 && k2 !== 'amount') v[k2] = e.target.value; });
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-fill]'); if (!b) return;
    v.amount = +b.dataset.fill; const f = $('[data-k=amount]', body); if (f) f.value = fmtNum(v.amount);
  });
  const a = $('[data-k=amount]', body); if (a) a.focus();
}
/* Màn hình chi tiết: tổng kết theo năm, biểu đồ, danh sách các lần góp và cài đặt mục tiêu. */
function charityDialog() {
  const cy = parts(today()).y; let y = cy, custom = false, showAll = false;
  const rec = sheet({ title: 'Từ thiện', actions: [{ label: 'Đóng', kind: 'ghost' }, { label: '+ Ghi nhận', kind: 'primary', fn: () => { charityGive(); return false; } }] });
  const body = $('.sbody', rec.el);
  const draw = () => {
    const top = body.scrollTop, c = S.charity, isBal = c.basis === 'balance', PCTS = isBal ? [0.5, 1, 2, 3, 5] : [1, 2, 3, 5, 10], PREV = isBal ? [0.5, 1, 2, 3] : [1, 2, 3, 5], d = charityData(), st = charityYear(y), sk = charityStreak(), k = ymKey(today()), tg = charityTarget(k), bi = charityBaseInfo(k);
    const list = d.list.filter(t => parts(t.day).y === y), shown = showAll ? list : list.slice(0, 20);
    const isCustom = custom || (c.pct > 0 && !PCTS.includes(c.pct));
    const goalSet = c.pct > 0 || c.min > 0;
    body.innerHTML = `
      <div class="pnav"><button class="sq" data-y="-1" aria-label="Năm trước">‹</button><div class="lab">Năm ${y}</div><button class="sq" data-y="1" aria-label="Năm sau" ${y >= cy + 1 ? 'disabled' : ''}>›</button></div>
      <div class="chhero"><span class="lbl">Đã góp trong năm ${y}</span><div class="big">${money(st.total)}</div><div class="muted">${st.total > 0 ? `${st.n} lần • ${st.given}/12 tháng có góp${goalSet && st.met ? ` • ${st.met} tháng đạt mục tiêu` : ''}` : 'Năm này chưa ghi nhận khoản nào'}</div></div>
      ${y === cy ? `<div class="cmonth">${charityProgress(k)}</div>` : ''}
      ${charityChart(st, 90)}
      <div>${kv('Trung bình mỗi tháng có góp', money(st.avg))}${kv('Tháng góp nhiều nhất', st.best ? `Tháng ${st.best.m} • ${money(st.best.sum)}` : '—')}${kv('Chuỗi tháng liên tiếp', sk.n > 0 ? `${sk.n} tháng${sk.done ? '' : ' (chưa ghi tháng này)'}` : '—')}${kv('Tổng từ trước đến nay', money(d.all))}</div>
      <div class="sec" style="margin:0.25rem 0 0"><h2>Mục tiêu hàng tháng</h2></div>
      <div class="muted">Chọn tính phần trăm trên thu nhập hay trên số dư các tài khoản.</div>
      <div class="chips wrap"><button class="chip ${!isBal ? 'on' : ''}" data-basis="income">Thu nhập</button><button class="chip ${isBal ? 'on' : ''}" data-basis="balance">Số dư tài khoản</button></div>
      <div class="muted">${isBal ? 'Tính trên số dư hiện có của các tài khoản bạn chọn, nên số tiền đổi theo tiền bạn đang có. Tháng đã qua dùng số dư dựng lại từ các giao dịch.' : 'Tháng đã qua tính trên thu nhập đã ghi. Tháng này và các tháng sau tính trên số lớn nhất giữa thu nhập đã ghi, thu nhập dự kiến (tab Dự báo) và số ước chừng bạn nhập bên dưới.'}</div>
      <div class="chips wrap"><button class="chip ${!c.pct && !custom ? 'on' : ''}" data-pct="0">Không đặt %</button>${PCTS.map(n => `<button class="chip ${!custom && c.pct === n ? 'on' : ''}" data-pct="${n}">${pctStr(n)}%</button>`).join('')}<button class="chip ${isCustom ? 'on' : ''}" data-pct="x">Khác</button></div>
      ${isCustom ? `<label class="fld"><span>Phần trăm thu nhập (VD 2,5)</span><input data-k="pct" inputmode="decimal" autocomplete="off" placeholder="VD: 2,5" value="${c.pct > 0 ? pctStr(c.pct) : ''}"></label>` : ''}
      <div class="cest ${tg.t > 0 ? '' : 'muted'}">${tg.t > 0 ? `Mục tiêu tháng này: <b>${money(tg.t)}</b>${tg.base > 0 ? ` (${pctStr(c.pct)}% của ${SRC[tg.src] || 'thu nhập'} ${money(tg.base)})` : ''}` : goalSet ? (isBal ? 'Các tài khoản được chọn chưa có số dư dương nên chưa tính được phần trăm.' : 'Chưa có thu nhập nào để tính phần trăm. Nhập "Thu nhập mỗi tháng để tính" ở dưới, hoặc ghi một khoản thu, hoặc thêm "Thu nhập dự kiến" ở tab Dự báo.') : 'Chưa đặt mục tiêu. Chọn một mức % ở trên để xem số tiền. Bạn vẫn có thể ghi nhận các khoản đã góp.'}</div>
      ${bi.base > 0 ? `<div class="muted cprev">Theo ${SRC[bi.src] || 'thu nhập'} ${money(bi.base)}: ${PREV.map(n => `<span class="nw">${pctStr(n)}% ≈ ${money(Math.ceil(bi.base * Math.round(n * 10) / 1e6) * 1000)}</span>`).join(' • ')}</div>` : ''}
      ${isBal ? `<div class="lbl" style="margin-top:0.25rem">Tài khoản được tính</div>${S.accounts.length ? `<div>${S.accounts.map(a => `<label class="check"><input type="checkbox" data-acc="${a.id}" ${chaAccIds().has(a.id) ? 'checked' : ''}> <span class="grow">${esc(a.name)} • ${money(a.balance)}</span></label>`).join('')}</div>` : '<div class="muted">Chưa có tài khoản nào. Thêm tài khoản ở tab Tổng quan.</div>'}<div class="muted">Mỗi tháng đều trích một phần số dư nên cộng dồn khá nhanh. Mức 0,5 đến 1% thường đủ nhẹ để giữ lâu dài.</div>` : `${moneyField('ref', 'Thu nhập mỗi tháng để tính (ước chừng, tùy chọn)', c.ref)}
      <div class="muted">Chưa ghi thu nhập hay chưa biết chắc tháng này nhận bao nhiêu? Nhập số ước chừng để app tính ngay. Nếu thu nhập đã ghi hoặc dự kiến cao hơn thì app dùng số cao hơn.</div>`}
      ${moneyField('min', 'Mức tối thiểu mỗi tháng (tùy chọn)', c.min)}
      ${totalRem() > 0 ? '<div class="muted">Bạn đang có nợ nên một mức nhỏ đều đặn (khoảng 1 đến 3% thu nhập) thường dễ giữ lâu dài hơn một khoản lớn rồi bỏ dở. Chọn mức nào tháng nào bạn cũng thấy thoải mái.</div>' : ''}
      ${goalSet ? `<label class="check"><input type="checkbox" data-k="fc" ${c.fc ? 'checked' : ''}> Tính khoản từ thiện dự kiến vào Dự báo</label>` : ''}
      <div class="sec" style="margin:0.5rem 0 0"><h2>Các lần đã góp năm ${y}</h2></div>
      ${list.length ? `<div>${shown.map(t => `<div class="line"><button class="lmain" data-edit="${t.id}"><span class="lname">${esc(t.note || 'Từ thiện')}</span><span class="lsub">${dt(t.day)}${acc(t.accId) ? ' • ' + esc(acc(t.accId).name) : ''}</span></button><span class="lamt">${money(t.amount)}</span></div>`).join('')}</div>${list.length > shown.length ? `<button class="btn ghost block" data-all>Hiện tất cả ${list.length} lần</button>` : ''}` : '<div class="muted">Chưa có khoản nào trong năm này.</div>'}`;
    body.scrollTop = top;
  };
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-y],[data-pct],[data-edit],[data-all],[data-basis]'); if (!b || b.disabled) return;
    if (b.dataset.basis) { const nb = b.dataset.basis; if (S.charity.basis !== nb) { custom = false; commit(() => { S.charity.basis = nb; }); } }
    else if (b.dataset.y) { y = Math.min(cy + 1, y + +b.dataset.y); showAll = false; draw(); }
    else if (b.dataset.pct !== undefined) {
      if (b.dataset.pct === 'x') { custom = true; draw(); const i = $('[data-k=pct]', body); if (i) i.focus(); }
      else { custom = false; const n = +b.dataset.pct; commit(() => { S.charity.pct = n; }); }
    }
    else if (b.dataset.edit) { const t = S.txns.find(x => x.id === +b.dataset.edit); if (t) txnDialog(t); }
    else if (b.dataset.all !== undefined) { showAll = true; draw(); }
  });
  body.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset && t.dataset.acc) {
      const id = +t.dataset.acc, set = chaAccIds(); if (t.checked) set.add(id); else set.delete(id);
      if (!set.size) { toast('Cần chọn ít nhất một tài khoản'); draw(); return; }
      const all = S.accounts.filter(a => a.include).map(a => a.id), same = set.size === all.length && all.every(x => set.has(x));
      commit(() => { S.charity.accs = same ? [] : [...set]; }); return; // chọn đủ mọi tài khoản = tự gồm cả tài khoản thêm sau này
    }
    const k = t.dataset && t.dataset.k; if (!k) return;
    if (k === 'pct') {
      const n = parseFloat(String(t.value).replace(',', '.')), v = isFinite(n) && n > 0 ? Math.min(100, Math.round(n * 10) / 10) : 0;
      if (!v) custom = true; // để ô nhập mở sẵn
      commit(() => { S.charity.pct = v; });
    } else if (k === 'ref') { const n = numD(t.value) || 0; commit(() => { S.charity.ref = n; }); }
    else if (k === 'min') { const n = numD(t.value) || 0; commit(() => { S.charity.min = n; }); }
    else if (k === 'fc') { const on = t.checked; commit(() => { S.charity.fc = on; }); }
  });
  renderHooks.add(draw);
  rec.onClose = () => renderHooks.delete(draw);
  draw();
}

/* --- Lịch nợ --- */
function insLine(i, withName) {
  const paid = paidAmt(i), r = Math.max(0, i.amount - paid), done = r === 0;
  const over = !done && i.day < today();
  const title = withName ? esc(debtName(i.debtId)) : dt(i.day);
  let sub = '';
  if (done) sub = withName ? '' : 'Đã trả';
  else if (paid > 0) sub = `Đã trả ${money(paid)} / ${money(i.amount)}`;
  else if (!withName) sub = dueLabel(i.day);
  return `<div class="line"><button class="lmain" data-act="editIns" data-id="${i.id}"><span class="lname ${over && !withName ? 'neg' : ''}">${title}</span>${sub ? `<span class="lsub ${over ? 'neg' : ''}">${sub}</span>` : ''}</button><span class="lamt ${done ? 'done' : ''}">${money(done ? i.amount : r)}</span>${done ? '<span class="ok-tag">✓</span>' : `<button class="pay" data-act="payOne" data-id="${i.id}" aria-label="Trả ${esc(debtName(i.debtId))}">Trả</button>`}</div>`;
}
function pcard(key, cls, head, body) {
  const open = ui.open.has(key);
  return `<div class="pcard ${cls} ${open ? 'open' : ''}"><button class="phead" data-toggle="${key}" aria-expanded="${open}">${head}</button><div class="pbody">${body}</div></div>`;
}
function periodCard(day, items, isNext) {
  const rem = sum(items, remOf), done = rem === 0, over = !done && day < today();
  const unpaid = items.filter(i => remOf(i) > 0);
  const head = `<div class="top"><div class="grow"><div class="t1">${dt(day)}</div><div class="t2 ${over ? 'neg' : ''}">${done ? 'Đã trả' : dueLabel(day)}</div></div><div class="tot">${done ? '✓' : money(rem)}</div>${CHEV}</div>`;
  const body = items.map(i => insLine(i, true)).join('') + (unpaid.length > 1 ? `<div class="pfoot"><button class="btn block" data-act="payDay" data-day="${day}">Trả cả kỳ (${money(rem)})</button></div>` : '');
  return pcard('d' + day, isNext ? 'next' : over ? 'over' : '', head, body);
}
function viewDebt() {
  const nx = nextDue(), rem = totalRem(), fd = freeDay();
  let h = `<header class="hdr"><h1>Lịch nợ</h1><div class="row"><button class="btn sm ghost" data-act="buy">Mua trả góp</button><button class="btn sm" data-act="addDebt">+ Khoản nợ</button></div></header>`;
  if (!S.debts.length) return h + adjLogCard() + `<section class="card"><div class="empty"><b>Chưa có khoản nợ nào</b>Thêm khoản nợ, app sẽ tự sinh lịch trả hằng tháng. Nợ đổi số tiền theo giai đoạn thì chia thành nhiều đợt.</div><button class="btn block" data-act="addDebt">+ Thêm khoản nợ</button></section>`;
  if (!ui.openInit) { ui.openInit = true; if (nx) ui.open.add('d' + nx.day); }
  h += `<p class="sumline">Còn phải trả <b>${money(rem)}</b>${fd ? ` • đến ${fmtDate(fd)}` : ' • đã hết nợ'}</p>
    <div class="seg"><button class="${ui.debtMode === 'period' ? 'on' : ''}" data-act="dmode" data-m="period">Theo kỳ</button><button class="${ui.debtMode === 'debt' ? 'on' : ''}" data-act="dmode" data-m="debt">Theo khoản nợ</button></div>`;
  if (ui.debtMode === 'period') {
    const by = new Map();
    S.ins.forEach(i => { const a = by.get(i.day); if (a) a.push(i); else by.set(i.day, [i]); });
    const days = [...by.keys()].sort((a, b) => a - b);
    const open = days.filter(d => by.get(d).some(i => remOf(i) > 0)), done = days.filter(d => !open.includes(d));
    h += open.map(d => periodCard(d, by.get(d), nx && nx.day === d)).join('') || '<div class="empty"><b>Đã trả hết</b>Không còn kỳ nào cần trả.</div>';
    if (done.length) h += pcard('paid', '', `<div class="top"><div class="grow"><div class="t1">Đã trả</div><div class="t2">${done.length} kỳ</div></div>${CHEV}</div>`, done.map(d => periodCard(d, by.get(d), false)).join(''));
  } else {
    h += byDebtStats().map(({ d, list, sched, paid, rem: r }) => {
      const un = list.filter(i => remOf(i) > 0).sort((a, b) => a.day - b.day), dn = list.filter(i => remOf(i) === 0).sort((a, b) => a.day - b.day);
      const nxt = un[0], pct = sched ? Math.round(paid / sched * 100) : 0;
      const head = `<div class="top"><div class="grow"><div class="t1">${esc(d.name)}</div><div class="t2">${nxt ? `Kỳ tới ${dt(nxt.day)} • ${money(remOf(nxt))}` : list.length ? 'Đã trả hết' : 'Chưa có kỳ nào'}</div></div><div class="tot">${money(r)}</div>${CHEV}</div><div class="prog"><i style="width:${pct}%"></i></div><div class="t2" style="margin-top:0.25rem">Đã trả ${pct}% • ${dn.length}/${list.length} kỳ</div>`;
      const body = un.map(i => insLine(i, false)).join('') + (dn.length ? pcard('p' + d.id, '', `<div class="top"><div class="grow"><div class="t2">Đã trả ${dn.length} kỳ</div></div>${CHEV}</div>`, dn.map(i => insLine(i, false)).join('')) : '') + `<div class="pfoot"><button class="btn ghost" data-act="adjDebt" data-id="${d.id}">Điều chỉnh kỳ</button><button class="btn ghost" data-act="editDebt" data-id="${d.id}">Sửa / thêm kỳ</button></div>`;
      return pcard('b' + d.id, '', head, body);
    }).join('');
  }
  return h + adjLogCard();
}
const KIND = { add: 'Cộng thêm', sub: 'Giảm bớt', set: 'Đặt lại', buy: 'Mua trả góp' };
function adjLogCard() {
  if (!S.adjLog.length) return '';
  const rows = S.adjLog.slice(0, 20).map(e => {
    const d = dayFromMs(e.ts), p = new Date(e.ts);
    return `<div class="line"><div class="lmain"><span class="lname">${esc(e.debtName)} • ${KIND[e.kind] || 'Điều chỉnh'} ${money(e.total)}</span><span class="lsub">${fmtDate(d)} ${pad(p.getHours())}:${pad(p.getMinutes())} • ${e.rows.length} kỳ</span></div><button class="pay soft" data-act="undoAdj" data-id="${e.id}">Hoàn tác</button></div>`;
  }).join('');
  return pcard('adjlog', '', `<div class="top"><div class="grow"><div class="t1">Lịch sử điều chỉnh</div><div class="t2">${S.adjLog.length} lần gần đây</div></div>${CHEV}</div>`, rows + '<button class="link danger" data-act="clearAdj" style="margin-top:0.5rem">Xóa toàn bộ lịch sử</button>');
}

/* --- Thu chi --- */
function range() {
  const a = ui.anchor;
  if (ui.range === 'day') return [a, a, (a === today() ? 'Hôm nay' : a === today() - 1 ? 'Hôm qua' : WD[dow(a)]) + ', ' + fmtDate(a)];
  if (ui.range === 'week') { const s = weekStart(a), e = s + 6, p = parts(s), q = parts(e); return [s, e, `Tuần ${p.d}/${p.m} – ${q.d}/${q.m}/${q.y}`]; }
  if (ui.range === 'month') { const p = parts(a); return [monthStart(a), monthEnd(a), `Tháng ${p.m}/${p.y}`]; }
  return [yearStart(a), yearEnd(a), `Năm ${parts(a).y}`];
}
function shiftRange(dir) {
  const a = ui.anchor;
  ui.anchor = ui.range === 'day' ? a + dir : ui.range === 'week' ? a + 7 * dir : ui.range === 'month' ? addMonths(monthStart(a), dir) : addMonths(yearStart(a), 12 * dir);
  ui.limit = 60;
}
const PAL = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)', 'var(--c7)', 'var(--c8)'];
function sumByCat(list, type) {
  const m = new Map(); list.forEach(t => { if (t.type === type) { const c = t.cat || 'Khác'; m.set(c, (m.get(c) || 0) + t.amount); } });
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}
/* Biểu đồ tròn bằng conic-gradient (nhẹ, không cần thư viện). */
function donut(arr) {
  const total = sum(arr, x => x[1]); if (!total) return '';
  const top = arr.slice(0, 7), rest = sum(arr.slice(7), x => x[1]); if (rest) top.push(['Còn lại', rest]);
  let acc = 0; const stops = top.map(([, v], i) => { const a = acc / total * 100; acc += v; return `${PAL[i]} ${a.toFixed(2)}% ${(acc / total * 100).toFixed(2)}%`; }).join(',');
  return `<div class="donut" style="background:conic-gradient(${stops})" role="img" aria-label="Biểu đồ chi theo danh mục"><div class="dhole"><span>Tổng chi</span><b>${short(total)}</b></div></div>
    <div class="legend">${top.map(([c, v], i) => `<div class="lg"><i style="background:${PAL[i]}"></i><span class="grow">${esc(c)}</span><span class="muted">${Math.round(v / total * 100)}%</span><b>${money(v)}</b></div>`).join('')}</div>`;
}
function prevRange(s, e) {
  if (ui.range === 'week') return [s - 7, e - 7, 'tuần trước'];
  if (ui.range === 'month') return [addMonths(s, -1), s - 1, 'tháng trước'];
  return [addMonths(s, -12), s - 1, 'năm trước'];
}
/* Tóm tắt bằng lời: so với kỳ trước, danh mục và ngày chi nhiều nhất, trung bình mỗi ngày. */
function summaryCard(s, e, list) {
  if (!list.length) return '';
  const st = dayStats(s, e), [ps, pe, pl] = prevRange(s, e), pst = dayStats(ps, pe), L = [];
  if (st.exp > 0) {
    let cmp;
    if (pst.exp > 0) { const p = Math.round((st.exp - pst.exp) / pst.exp * 100); cmp = p === 0 ? `, ngang ${pl}` : `, ${p > 0 ? 'tăng' : 'giảm'} ${Math.abs(p)}% so với ${pl} (${money(pst.exp)})`; }
    else cmp = `, chưa có số liệu ${pl} để so sánh`;
    L.push(`Chi <b>${money(st.exp)}</b>${cmp}.`);
    const cats = sumByCat(list, 'EXPENSE'), byDay = new Map();
    list.forEach(t => { if (t.type === 'EXPENSE') byDay.set(t.day, (byDay.get(t.day) || 0) + t.amount); });
    L.push(`Danh mục chi nhiều nhất: <b>${esc(cats[0][0])}</b> (${Math.round(cats[0][1] / st.exp * 100)}% tổng chi).`);
    const bd = [...byDay.entries()].sort((a, b) => b[1] - a[1])[0];
    L.push(`Ngày chi nhiều nhất: <b>${fmtDate(bd[0])}</b> (${money(bd[1])}).`);
    L.push(`Trung bình mỗi ngày: <b>${money(Math.round(st.exp / Math.max(1, Math.min(e, today()) - s + 1)))}</b>.`);
  }
  if (st.inc > 0) L.push(`Thu <b>${money(st.inc)}</b>.`);
  const net = st.inc - (st.exp - st.credit) - st.debt;
  L.push(net >= 0 ? `Dòng tiền kỳ này: dư <b class="pos">${money(net)}</b>.` : `Dòng tiền kỳ này: âm <b class="neg">${money(-net)}</b>.`);
  return `<section class="card"><h3>Tóm tắt</h3><ul class="sumul">${L.map(x => `<li>${x}</li>`).join('')}</ul></section>`;
}
/* Ngân sách tháng theo danh mục. */
function budgetStats(s, e) {
  const keys = Object.keys(S.budgets).filter(k => S.budgets[k] > 0); if (!keys.length) return [];
  const spent = new Map(); for (const t of S.txns) if (t.type === 'EXPENSE' && t.day >= s && t.day <= e) spent.set(t.cat || 'Khác', (spent.get(t.cat || 'Khác') || 0) + t.amount);
  return keys.map(c => { const b = S.budgets[c], sp = spent.get(c) || 0; return { cat: c, budget: b, spent: sp, pct: Math.round(sp / b * 100) }; }).sort((a, b) => b.pct - a.pct);
}
function budgetCard(s, e) {
  const bs = budgetStats(s, e);
  if (!bs.length) return `<section class="card between"><div><b>Ngân sách</b><span class="muted" style="display:block">Đặt hạn mức chi mỗi tháng cho từng danh mục</span></div><button class="btn sm ghost" data-act="budget">Đặt</button></section>`;
  const tb = sum(bs, x => x.budget), ts = sum(bs, x => x.spent);
  return `<section class="card"><div class="between" style="margin-bottom:0.625rem"><h3 style="margin:0">Ngân sách tháng</h3><button class="link" data-act="budget">Sửa</button></div>
    ${bs.map(x => `<div class="cbar"><div class="between"><span>${esc(x.cat)}</span><span class="nw"><b class="${x.pct > 100 ? 'neg' : ''}">${money(x.spent)}</b> <span class="muted">/ ${money(x.budget)}</span></span></div><div class="bar bud ${x.pct > 100 ? 'over' : x.pct >= 80 ? 'warn' : ''}"><i style="width:${Math.min(100, Math.max(2, x.pct))}%"></i></div><div class="muted">${x.pct > 100 ? `Vượt ${money(x.spent - x.budget)}` : `Còn ${money(x.budget - x.spent)}`} (${x.pct}%)</div></div>`).join('')}
    <div class="kv" style="border-top:1px solid var(--line);margin-top:0.375rem"><span>Tổng đã chi / ngân sách</span><b>${short(ts)} / ${short(tb)}</b></div></section>`;
}
function budgetDialog() {
  const cats = allCats(), keep = Object.keys(S.budgets).filter(c => !cats.includes(c));
  sheet({
    title: 'Ngân sách mỗi tháng',
    body: `<div class="muted">Nhập số tiền tối đa muốn chi mỗi tháng cho từng danh mục. Để trống nếu không giới hạn. Muốn bớt danh mục? Vào Dự báo › Cài đặt › Danh mục & gợi ý.</div>${cats.map((c, i) => moneyField('b' + i, c, S.budgets[c] || 0, `data-bc="${i}"`)).join('')}`,
    actions: [cancel, { label: 'Lưu', kind: 'primary', fn: el => { const b = {}; keep.forEach(c => { b[c] = S.budgets[c]; }); $$('[data-bc]', el).forEach(i => { const n = numD(i.value) || 0; if (n > 0) b[cats[+i.dataset.bc]] = n; }); commit(() => { S.budgets = b; }); } }],
  });
}
/* Giao dịch nhanh: các khoản lặp lại nhiều lần gần đây (cùng loại, danh mục, chi tiết, số tiền, tài khoản). */
let qMemo = { rev: -1, day: -1, list: [] };
const quickKey = q => `${q.type}|${q.cat}|${q.note}|${q.amount}|${q.accId}`;
function quickAll() {
  if (qMemo.rev === rev && qMemo.day === today()) return qMemo.all;
  const since = today() - 120, m = new Map();
  for (const t of S.txns) {
    if (t.day < since || (t.type !== 'EXPENSE' && t.type !== 'INCOME') || t.viaDebt != null || !acc(t.accId)) continue;
    const k = `${t.type}|${t.cat}|${t.note}|${t.amount}|${t.accId}`, e = m.get(k);
    if (e) { e.n++; if (t.day > e.last) e.last = t.day; } else m.set(k, { type: t.type, cat: t.cat, note: t.note || '', amount: t.amount, accId: t.accId, n: 1, last: t.day });
  }
  const all = [...m.values()].filter(x => x.n >= 2).sort((a, b) => b.n - a.n || b.last - a.last);
  qMemo = { rev, day: today(), all }; return all;
}
const quickList = () => quickAll().filter(q => !S.hideQuick.includes(quickKey(q))).slice(0, 6);
function viewTxn() {
  if (ui.search) return `<div class="narrow">${viewSearch()}</div>`;
  const [s, e, label] = range();
  const list = S.txns.filter(t => t.day >= s && t.day <= e).sort((a, b) => b.day - a.day || b.created - a.created);
  const st = dayStats(s, e), net = st.inc - (st.exp - st.credit) - st.debt;
  const isNow = ui.range === 'day' ? ui.anchor === today() : today() >= s && today() <= e;
  const quick = quickList(); ui.quick = quick;
  let a = '', h = `<header class="hdr"><h1>Thu chi</h1><div class="row">${isNow ? '' : '<button class="btn sm ghost" data-act="rToday">Về hôm nay</button>'}</div></header>`;
  if (quick.length) a += `<div class="quick"><span class="lbl">Ghi nhanh hôm nay</span><div class="chips">${quick.map((q, i) => `<button class="chip" data-act="quick" data-i="${i}">${esc(q.note || q.cat)} <small>${q.type === 'INCOME' ? '+' : ''}${short(q.amount)}</small></button>`).join('')}</div></div>`;
  a += `<div class="seg">${[['day', 'Ngày'], ['week', 'Tuần'], ['month', 'Tháng'], ['year', 'Năm']].map(([k, l]) => `<button class="${ui.range === k ? 'on' : ''}" data-act="range" data-r="${k}">${l}</button>`).join('')}</div>
  <div class="pnav"><button class="sq" data-act="rPrev" aria-label="Trước">‹</button><div class="lab">${esc(label)}</div><button class="sq" data-act="rNext" aria-label="Sau">›</button></div>
  <section class="card">${kv('Thu', sg(st.inc, '+'), 'pos')}${kv('Chi', sg(st.exp, '-'))}${st.credit ? `<div class="muted" style="margin:-0.25rem 0 0.25rem">trong đó ${money(st.credit)} mua trả góp (chưa trừ tiền, sẽ tính khi trả nợ)</div>` : ''}${st.debt ? kv('Trả nợ', '-' + money(st.debt)) : ''}<div style="border-top:1px solid var(--line);margin:0.375rem 0 0.125rem"></div>${kv('Chênh lệch', money(net), net < 0 ? 'neg' : net > 0 ? 'pos' : '')}</section>`;
  if (ui.range === 'day') {
    a += `<section class="card"><h3>Ghi chú tài chính hôm nay</h3><textarea class="notebox" maxlength="1000" id="dayNote" data-day="${s}" placeholder="Có gì đặc biệt hoặc cần nhớ về tiền trong ngày...">${esc(S.notes[s] || '')}</textarea></section>`;
    if (!list.length) {
      const src = S.txns.filter(t => t.day === s - 1 && (t.type === 'EXPENSE' || t.type === 'INCOME') && t.viaDebt == null && acc(t.accId));
      if (src.length) a += `<button class="btn ghost block" style="margin-bottom:0.75rem" data-act="copyDay" data-from="${s - 1}" data-to="${s}">Chép ${src.length} giao dịch của ${dayLabel(s - 1).toLowerCase()}</button>`;
    }
  } else {
    a += summaryCard(s, e, list);
    const ex = sumByCat(list, 'EXPENSE'), inc = sumByCat(list, 'INCOME');
    if (ex.length) a += `<section class="card"><h3>Chi theo danh mục</h3>${donut(ex)}</section>`;
    if (ui.range === 'month') a += budgetCard(s, e);
    if (inc.length) a += `<section class="card"><h3>Thu theo danh mục</h3>${inc.map(([c, v]) => `<div class="cbar"><div class="between"><span>${esc(c)}</span><b>${money(v)}</b></div><div class="bar inc"><i style="width:${Math.max(3, Math.round(v / inc[0][1] * 100))}%"></i></div></div>`).join('')}</section>`;
  }
  return h + `<div class="tx2"><aside class="txa">${a}</aside><div class="txb"><div id="tlist">${txnList(list, s, e)}</div></div></div>`;
}
const curList = () => { const [s, e] = range(); return [S.txns.filter(t => t.day >= s && t.day <= e).sort((a, b) => b.day - a.day || b.created - a.created), s, e]; };
/* Danh sách theo ngày (gồm cả ngày chỉ có ghi chú), phân trang. */
function txnList(list, s, e) {
  let h = '';
  const byDay = new Map(); list.forEach(t => { const a = byDay.get(t.day); if (a) a.push(t); else byDay.set(t.day, [t]); });
  const dsum = day => { let inc = 0, exp = 0; for (const t of byDay.get(day) || []) { if (t.type === 'INCOME') inc += t.amount; else if (t.type === 'EXPENSE') exp += t.amount; } return { inc, exp }; };
  if (ui.range !== 'day') Object.keys(S.notes).map(Number).filter(d => d >= s && d <= e).forEach(d => { if (!byDay.has(d)) byDay.set(d, []); });
  const days = [...byDay.keys()].sort((a, b) => b - a);
  if (!list.length && !days.length) h += `<div class="empty">Chưa có giao dịch ${ui.range === 'day' ? 'trong ngày này' : 'trong kỳ này'}.<br>Bấm + để ghi thu/chi.</div>`;
  let shown = 0, more = false;
  for (const day of days) {
    if (shown >= ui.limit) { more = true; break; }
    const items = byDay.get(day);
    if (ui.range !== 'day') {
      const ds = dsum(day);
      h += `<div class="dayh"><button class="dtitle" data-act="dayNote" data-day="${day}">${dayLabel(day)}<small>${S.notes[day] ? 'Có ghi chú' : '+ Ghi chú'}</small></button><span class="dnet">${ds.inc ? '+' + short(ds.inc) + ' ' : ''}${ds.exp ? '-' + short(ds.exp) : ''}</span></div>`;
      if (S.notes[day]) h += `<div class="dnote">${esc(S.notes[day])}</div>`;
    }
    if (items.length) h += '<div class="list">' + items.map(txRow).join('') + '</div>';
    shown += items.length || 1;
  }
  if (more) h += `<button class="btn ghost more" data-act="more">Hiện thêm</button>`;
  return h;
}
/* Tìm kiếm toàn bộ giao dịch (không dấu): chi tiết, danh mục, tài khoản, số tiền. */
let sMemo = { rev: -1, idx: [] };
function searchIdx() {
  if (sMemo.rev !== rev) sMemo = { rev, idx: S.txns.map(t => ({ t, text: norm(`${t.cat || ''} ${t.note || ''} ${(acc(t.accId) || {}).name || ''} ${t.viaDebt != null ? 'tra gop ' + debtName(t.viaDebt) : ''}`) + ' ' + t.amount })) };
  return sMemo.idx;
}
function searchHits() {
  const toks = norm(ui.q).split(/\s+/).map(x => x.replace(/[.,]/g, '')).filter(Boolean);
  if (!toks.length && !ui.qcat) return null;
  return searchIdx().filter(x => (!ui.qcat || x.t.cat === ui.qcat) && toks.every(k => x.text.includes(k))).map(x => x.t).sort((a, b) => b.day - a.day || b.created - a.created);
}
function searchResults() {
  const hits = searchHits();
  if (!hits) return '<div class="empty">Gõ từ khóa hoặc chọn danh mục để tìm.<br><span class="muted">Ví dụ: "ca phe", "50000", "luong"</span></div>';
  if (!hits.length) return '<div class="empty"><b>Không thấy kết quả</b>Thử từ khóa ngắn hơn hoặc bỏ lọc danh mục.</div>';
  const inc = sum(hits.filter(t => t.type === 'INCOME'), t => t.amount), exp = sum(hits.filter(t => t.type === 'EXPENSE'), t => t.amount);
  let h = `<section class="card"><b>${hits.length} giao dịch</b>${inc ? kv('Tổng thu', sg(inc, '+'), 'pos') : ''}${exp ? kv('Tổng chi', sg(exp, '-')) : ''}</section>`;
  let day = null, open = false, shown = 0;
  for (const t of hits) {
    if (shown >= ui.limit) { if (open) h += '</div>'; return h + '<button class="btn ghost more" data-act="more">Hiện thêm</button>'; }
    if (t.day !== day) { if (open) h += '</div>'; day = t.day; h += `<div class="dayh"><span class="dtitle" style="display:flex;align-items:center">${fmtDate(day)} • ${WD[dow(day)]}</span></div><div class="list">`; open = true; }
    h += txRow(t); shown++;
  }
  return h + (open ? '</div>' : '');
}
function viewSearch() {
  return `<header class="hdr"><h1>Tìm giao dịch</h1><button class="btn sm ghost" data-act="search">Đóng</button></header>
  <input id="qBox" class="qbox" type="search" enterkeyhint="search" autocomplete="off" placeholder="Tìm chi tiết, danh mục, số tiền..." value="${esc(ui.q)}">
  <label class="fld" style="margin:0.625rem 0 0.75rem"><span>Danh mục</span><select id="qCat"><option value="">Tất cả</option>${[...allCatsFull(), 'Trả nợ', 'Chuyển tiền'].map(c => `<option ${ui.qcat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
  <div id="sres">${searchResults()}</div>`;
}

function txRow(x) {
  const from = x.viaDebt != null ? 'Trả góp ' + debtName(x.viaDebt) : acc(x.accId) ? acc(x.accId).name : x.type === 'DEBT_PAY' ? 'không trừ tài khoản' : '(đã xóa)', to = acc(x.toAccId) ? acc(x.toAccId).name : '(đã xóa)';
  const title = x.type === 'TRANSFER' ? `Chuyển ${esc(from)} → ${esc(to)}` : esc(x.cat || 'Khác');
  const sub = [x.type === 'TRANSFER' ? '' : esc(from), esc(x.note)].filter(Boolean).join(' • ');
  const sign = x.type === 'INCOME' ? '+' : x.type === 'TRANSFER' ? '' : '-';
  return `<button class="item" data-act="editTxn" data-id="${x.id}"><span class="grow"><b>${title}</b>${sub ? `<span class="muted" style="display:block">${sub}</span>` : ''}</span><span class="amt ${x.type === 'INCOME' ? 'pos' : x.type === 'TRANSFER' ? '' : 'neg'}">${sign}${money(x.amount)}</span></button>`;
}

/* --- Dự báo --- */
/* Các khoản gia hạn / chi định kỳ đến hạn trong kỳ, gộp theo tên. */
function subList(c, x) {
  if (!S.subs.length) return '';
  const g = new Map();
  subOccurrences(c.cutoff).sort((a, b) => a.day - b.day).forEach(o => { const e = g.get(o.id); if (e) { e.n++; e.total += o.amount; } else g.set(o.id, { name: o.name, n: 1, total: o.amount, first: o.day }); });
  return `<div class="subl"><span class="lbl">Gia hạn & chi định kỳ trong ${x} tháng tới</span>${[...g.values()].map(e => `<div class="kv"><span>${esc(e.name)}<small class="blk">${e.n > 1 ? `${e.n} lần, từ ${fmtDate(e.first)}` : fmtDate(e.first)}</small></span><b>${money(e.total)}</b></div>`).join('') || '<div class="muted" style="padding:0.25rem 0">Không có khoản nào đến hạn trong thời gian này.</div>'}</div>`;
}
function fcResult() {
  const x = ui.fcMonths, c = cashflow(x), cp = parts(c.cutoff);
  return `<div class="res">${kv('Tính đến hết', `tháng ${cp.m}/${cp.y}`)}
    ${kv(`Phải trả trong ${x} tháng tới`, money(c.total))}
    ${c.dueSub || c.dueCha ? `<div class="muted" style="margin:-0.25rem 0 0.25rem">Nợ ${money(c.dueDebt)}${c.dueSub ? ` + gia hạn & chi định kỳ ${money(c.dueSub)}` : ''}${c.dueCha ? ` + từ thiện dự kiến ${money(c.dueCha)}` : ''}</div>` : ''}
    ${c.useInc ? kv('Thu nhập dự kiến', '+' + money(c.inc), 'pos') : ''}
    <div class="rbig ${c.after < 0 ? 'bad' : ''}"><span class="lbl">Tiền còn lại sau ${x} tháng</span><b>${money(c.after)}</b>${c.after < 0 ? `<span class="muted">Thiếu ${money(-c.after)}${c.useInc ? ' dù đã tính thu nhập dự kiến' : ' nếu không có thu nhập mới'}</span>` : ''}</div>
    ${c.lastRow ? kv(`Riêng tháng ${fmtYM(c.cutK)} phải trả`, money(c.lastRow.due)) : ''}
    ${kv('Nợ còn lại sau mốc đó', money(c.debtLeft))}${subList(c, x)}</div>`;
}
function fcRest() {
  const c = cashflow(ui.fcMonths);
  if (!c.rows.some(r => r.due > 0 || r.inc > 0)) return '<section class="card"><div class="empty">Chưa có khoản nợ, gia hạn hay chi định kỳ nào đến hạn nên chưa có gì để dự báo.</div></section>';
  const max = Math.max(1, ...c.rows.map(r => r.due));
  const pk = c.rows.reduce((a, b) => (b.due > a.due ? b : a));
  const lastIn = c.rows.filter(r => r.inRange).length - 1;
  return `<section class="card"><h3>Dòng tiền từng tháng ${c.useInc ? '(có thu nhập dự kiến)' : '(nếu không có thu nhập mới)'}</h3><p class="muted" style="margin:-0.375rem 0 0.5rem">Tiền hiện có ${money(c.m)}. Phần tô màu là các tháng nằm trong ${ui.fcMonths} tháng đã chọn.</p>
    <table class="ft"><thead><tr><th>Tháng</th><th>Phải trả</th><th>Còn lại</th></tr></thead><tbody>${c.rows.map((r, i) => `<tr class="${r.inRange ? 'in' : ''} ${i === lastIn ? 'cut' : ''}"><td>${fmtYM(r.k)}${r.sub || r.cha ? [r.debt ? `nợ ${fmtNum(r.debt)}` : '', r.sub ? `định kỳ ${fmtNum(r.sub)}` : '', r.cha ? `từ thiện ${fmtNum(r.cha)}` : ''].filter(Boolean).map(x => `<small>${x}</small>`).join('') : ''}${r.inc ? `<small class="posn">+ thu nhập ${fmtNum(r.inc)}</small>` : ''}</td><td>${money(r.due)}</td><td class="${r.left < 0 ? 'neg' : ''}" style="${r.left < 0 ? 'font-weight:700' : ''}">${money(r.left)}</td></tr>`).join('')}</tbody></table></section>
  <section class="card"><h3>Phải trả mỗi tháng</h3><div class="chart">${c.rows.map(r => `<div class="col ${r.inRange ? '' : 'out'}"><span>${short(r.due)}</span><i style="height:${Math.max(2, Math.round(110 * r.due / max))}px"></i><span>${fmtYM(r.k)}</span></div>`).join('')}</div><p class="muted" style="margin-top:0.375rem">Tháng nặng nhất: ${fmtYM(pk.k)} (${money(pk.due)})</p></section>`;
}
function incomeCard() {
  const list = S.incomes.slice().sort((a, b) => a.nextDay - b.nextDay);
  return `<section class="card"><div class="between" style="margin-bottom:0.375rem"><h3 style="margin:0">Thu nhập dự kiến</h3><button class="link" data-act="addInc">+ Thêm</button></div>
    ${list.length ? list.map(i => `<div class="line"><button class="lmain" data-act="editInc" data-id="${i.id}"><span class="lname">${esc(i.name)}</span><span class="lsub">${fmtDate(i.nextDay)} • ${perLabel(i.period)}</span></button><span class="lamt pos">+${money(i.amount)}</span></div>`).join('') +
      `<label class="check" style="margin-top:0.375rem"><input type="checkbox" id="fcInc" ${S.meta.fcInc ? 'checked' : ''}> Tính cả thu nhập dự kiến vào dự báo</label>` : '<p class="muted">Thêm lương hoặc khoản thu đều đặn rồi bật công tắc để xem dự báo sát thực tế hơn. Mặc định dự báo không tính thu nhập.</p>'}</section>`;
}
function viewForecast() {
  const x = ui.fcMonths, stats = byDebtStats().filter(s => s.rem > 0), tr = totalRem();
  const hd = '<header class="hdr"><h1>Dự báo</h1></header>';
  let h = `<section class="card" id="fcCard"><h3>Sau bao nhiêu tháng?</h3>
    <div class="chips fit" id="fcChips">${[1, 3, 6, 12].map(n => `<button class="chip ${n === x ? 'on' : ''}" data-act="fcSet" data-n="${n}" aria-label="${n} tháng">${n}</button>`).join('')}</div>
    <label class="fcother"><span>Hoặc nhập số tháng khác</span><span class="row"><input id="fcIn" inputmode="numeric" value="${x}" aria-label="Số tháng"><span>tháng</span></span></label>
    <div id="fcRes">${fcResult()}</div></section>${incomeCard()}`;
  let side = '';
  if (stats.length) side += `<section class="card"><h3>Nợ còn lại theo khoản</h3>${stats.sort((a, b) => b.rem - a.rem).map(s => `<div class="cbar"><div class="between"><span>${esc(s.d.name)}</span><b>${money(s.rem)}</b></div><div class="bar"><i style="width:${Math.max(3, Math.round(s.rem / Math.max(1, tr) * 100))}%"></i></div></div>`).join('')}</section>`;
  const set = `<div class="sec"><h2>Cài đặt</h2></div><section class="card"><p class="muted" style="margin-bottom:0.75rem">Dữ liệu chỉ nằm trong trình duyệt trên thiết bị này, không gửi đi đâu. Xóa dữ liệu duyệt web, gỡ app hoặc đổi máy sẽ làm mất dữ liệu.</p><button class="btn ghost block" data-act="cats" style="margin-bottom:0.625rem">Danh mục & gợi ý ghi nhanh</button><div class="pfoot" style="margin:0 0 0.5rem"><button class="btn ghost" data-act="backup">Sao lưu</button><button class="btn ghost" data-act="import">Khôi phục</button></div><input type="file" id="impFile" accept=".json,application/json" hidden><p class="muted" style="margin-bottom:0.75rem">${S.meta.lastBackup ? 'Sao lưu gần nhất: ' + fmtDate(dayFromMs(S.meta.lastBackup)) : 'Chưa sao lưu lần nào.'}</p><button class="btn danger block" data-act="wipe">Xóa toàn bộ dữ liệu</button></section>`;
  return `${hd}<div class="fc2"><div class="fca">${h}${side}</div><div class="fcb"><div id="fcRest">${fcRest()}</div></div></div><div class="fcset">${set}</div>`;
}
function fcUpdate() {
  $('#fcRes').innerHTML = fcResult(); $('#fcRest').innerHTML = fcRest();
  $$('#fcChips .chip').forEach(b => b.classList.toggle('on', +b.dataset.n === ui.fcMonths));
}

const VIEWS = { dash: viewDash, debt: viewDebt, txn: viewTxn, fc: viewForecast };
const renderHooks = new Set(); // hộp thoại đang mở cần vẽ lại sau mỗi lần dữ liệu đổi
function render() {
  const view = $('#view'), same = view.dataset.tab === ui.tab, y = same ? window.scrollY : 0;
  view.dataset.tab = ui.tab; view.innerHTML = VIEWS[ui.tab]();
  $$('#nav button').forEach(b => { const on = b.dataset.tab === ui.tab; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  window.scrollTo(0, y);
  renderHooks.forEach(f => f());
}

/* ====================== Sự kiện ====================== */
document.addEventListener('click', e => {
  if (Date.now() - lastClose < 350) { e.preventDefault(); return; } // chạm xuyên sau khi đóng hộp thoại / bấm đúp
  const nav = e.target.closest('#nav [data-tab]');
  if (nav) { if (ui.tab !== nav.dataset.tab) { ui.tab = nav.dataset.tab; render(); window.scrollTo(0, 0); } return; }
  const tg = e.target.closest('[data-toggle]');
  if (tg) { // mở/thu gọn thẻ mà không dựng lại cả trang
    const card = tg.closest('.pcard'), k = tg.dataset.toggle, o = card.classList.toggle('open');
    if (o) ui.open.add(k); else ui.open.delete(k);
    tg.setAttribute('aria-expanded', o); return;
  }
  const el = e.target.closest('[data-act]'); if (!el || el.closest('.scrim')) return;
  const id = el.dataset.id ? +el.dataset.id : null, act = el.dataset.act;
  const insById = i => S.ins.find(x => x.id === i);
  switch (act) {
    case 'addAcc': accountDialog(null); break;
    case 'editAcc': accountDialog(acc(id)); break;
    case 'goToday': ui.tab = 'txn'; ui.range = 'day'; ui.anchor = today(); ui.search = false; render(); window.scrollTo(0, 0); break;
    case 'payDay': payDialog(S.ins.filter(i => i.day === +el.dataset.day), `Trả kỳ ${fmtDate(+el.dataset.day)}`); break;
    case 'payOne': payDialog([insById(id)], 'Trả nợ'); break;
    case 'editIns': insDialog(insById(id)); break;
    case 'addDebt': debtDialog(null); break;
    case 'buy': buyDialog(null); break;
    case 'undoAdj': {
      const e = S.adjLog.find(x => x.id === id); if (!e) break;
      const pr = adjProblem(e);
      if (pr) sheet({ title: 'Chưa thể hoàn tác', body: `<p>${esc(pr)}</p><p class="muted">Hãy chỉnh lại các kỳ bằng tay nếu cần, hoặc xóa dòng này khỏi lịch sử (không thay đổi số nợ hay số dư).</p>`, actions: [{ label: 'Xóa khỏi lịch sử', kind: 'danger', fn: () => { commit(() => { S.adjLog = S.adjLog.filter(x => x.id !== e.id); }); toast('Đã xóa khỏi lịch sử'); } }, { label: 'Đóng', kind: 'primary' }] });
      else confirmDlg('Hoàn tác lần điều chỉnh này?', `${e.debtName} • ${KIND[e.kind]} ${money(e.total)}. ${e.rows.length} kỳ sẽ về số tiền cũ${e.txnId ? ', khoản thanh toán/chi kèm theo cũng được gỡ' : ''}.`, 'Hoàn tác', () => { undoAdj(e); toast('Đã hoàn tác'); });
      break;
    }
    case 'clearAdj': confirmDlg('Xóa toàn bộ lịch sử điều chỉnh?', 'Chỉ xóa phần ghi chép; số nợ và số dư hiện tại giữ nguyên. Sau đó không thể hoàn tác các lần điều chỉnh cũ.', 'Xóa', () => { commit(() => { S.adjLog = []; }); toast('Đã xóa lịch sử'); }); break;
    case 'adjDebt': adjDialog(S.debts.find(d => d.id === id)); break;
    case 'editDebt': debtDialog(S.debts.find(d => d.id === id)); break;
    case 'dmode': ui.debtMode = el.dataset.m; render(); break;
    case 'range': ui.range = el.dataset.r; ui.limit = 60; render(); break;
    case 'rPrev': shiftRange(-1); render(); break;
    case 'rNext': shiftRange(1); render(); break;
    case 'rToday': ui.anchor = today(); ui.limit = 60; render(); break;
    case 'more': ui.limit += 60; if (ui.search) { $('#sres').innerHTML = searchResults(); } else { const [l, s0, e0] = curList(); $('#tlist').innerHTML = txnList(l, s0, e0); } break;
    case 'addTxn': txnDialog(null, ui.range === 'day' ? ui.anchor : undefined); break;
    case 'editTxn': {
      const t = S.txns.find(x => x.id === id);
      if (t.type === 'DEBT_PAY') {
        sheet({ title: 'Khoản trả nợ', body: `<p>${esc(t.note)}</p><div class="kv"><span>Số tiền</span><b>${money(t.amount)}</b></div><div class="kv"><span>Ngày</span><b>${fmtDate(t.day)}</b></div><p class="muted">${t.insId != null ? 'Hoàn tác sẽ hoàn lại tiền vào tài khoản và mở lại phần nợ của kỳ đó.' : 'Đây là khoản thanh toán trước để giảm nợ. Hoàn tác chỉ hoàn lại tiền vào tài khoản, các kỳ đã giảm không tự khôi phục (hãy sửa lại số tiền kỳ nếu cần).'}</p>`, actions: [{ label: 'Đóng', kind: 'ghost' }, { label: 'Hoàn tác khoản trả', kind: 'danger', fn: () => { undoPayment(t.id); toast('Đã hoàn tác'); } }] });
      } else if (t.viaDebt != null) {
        sheet({ title: 'Mua trả góp', body: `<p>${esc(t.note)}</p><div class="kv"><span>Số tiền</span><b>${money(t.amount)}</b></div><div class="kv"><span>Ngày</span><b>${fmtDate(t.day)}</b></div><p class="muted">Khoản này đã được cộng vào lịch nợ ${esc(debtName(t.viaDebt))}. Xóa giao dịch chỉ xóa dòng ghi chi tiêu, không đổi lịch nợ (dùng "Lịch sử điều chỉnh" để hoàn tác cả hai).</p>`, actions: [{ label: 'Đóng', kind: 'ghost' }, { label: 'Xóa dòng chi', kind: 'danger', fn: () => deleteTxn(t) }] });
      } else txnDialog(t);
      break;
    }
    case 'dayNote': noteDialog(+el.dataset.day); break;
    case 'fcSet': ui.fcMonths = +el.dataset.n; $('#fcIn').value = ui.fcMonths; fcUpdate(); break;
    case 'addSub': subDialog(null); break;
    case 'editSub': subDialog(S.subs.find(s => s.id === id)); break;
    case 'renewSub': renewDialog(S.subs.find(x => x.id === id)); break;
    case 'wipe': wipeFlow(); break;
    case 'gsearch': ui.tab = 'txn'; ui.search = true; ui.limit = 60; render(); window.scrollTo(0, 0); { const q = $('#qBox'); if (q) { q.focus(); q.select(); } } break;
    case 'search': ui.search = !ui.search; ui.limit = 60; if (!ui.search) { ui.q = ''; ui.qcat = ''; } render(); window.scrollTo(0, 0); if (ui.search) { const q = $('#qBox'); if (q) q.focus(); } break;
    case 'budget': budgetDialog(); break;
    case 'cats': catsDialog(); break;
    case 'charOpen': charityDialog(); break;
    case 'charGive': charityGive(); break;
    case 'goBudget': ui.tab = 'txn'; ui.range = 'month'; ui.anchor = today(); ui.search = false; render(); window.scrollTo(0, 0); break;
    case 'quick': {
      const q = ui.quick[+el.dataset.i]; if (!q || !acc(q.accId) || Date.now() - (ui.lastQuick || 0) < 700) break;
      ui.lastQuick = Date.now();
      const c = cloneTxn(q, today());
      toast(`Đã ghi ${q.type === 'INCOME' ? '+' : '-'}${money(q.amount)} • ${q.note || q.cat}`, { label: 'Hoàn tác', fn: () => deleteTxn(c) });
      break;
    }
    case 'copyDay': {
      const from = +el.dataset.from, to = +el.dataset.to;
      const src = S.txns.filter(t => t.day === from && (t.type === 'EXPENSE' || t.type === 'INCOME') && t.viaDebt == null && acc(t.accId));
      if (!src.length) break;
      const made = []; commit(() => { src.forEach(t => { const c = { id: nid(), type: t.type, amount: t.amount, accId: t.accId, toAccId: null, cat: t.cat, note: t.note, day: to, insId: null, created: Date.now() }; S.txns.push(c); applyTxn(c, 1); made.push(c); }); });
      toast(`Đã chép ${made.length} giao dịch`, { label: 'Hoàn tác', fn: () => commit(() => { made.forEach(c => { applyTxn(c, -1); }); S.txns = S.txns.filter(x => !made.includes(x)); }) });
      break;
    }
    case 'addInc': incomeDialog(null); break;
    case 'editInc': incomeDialog(S.incomes.find(x => x.id === id)); break;
    case 'backup': exportData(); break;
    case 'snooze': commit(() => { S.meta.snooze = Date.now() + 7 * 864e5; }); break;
    case 'import': $('#impFile').click(); break;
  }
});
let qTimer;
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'qBox') { clearTimeout(qTimer); qTimer = setTimeout(() => { ui.q = t.value; ui.limit = 60; const r = $('#sres'); if (r) r.innerHTML = searchResults(); }, 120); return; }
  if (t.id === 'fcIn') { // nhập số tháng tùy ý, cập nhật kết quả ngay mà không mất con trỏ
    t.value = digits(t.value).slice(0, 3);
    const n = Math.min(120, Math.max(1, +t.value || 0));
    if (+t.value >= 1) { ui.fcMonths = n; fcUpdate(); }
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'impFile') { const f = t.files && t.files[0]; t.value = ''; importFile(f); return; }
  if (t.id === 'fcIn') { t.value = ui.fcMonths; }
  if (t.id === 'qCat') { ui.qcat = t.value; ui.limit = 60; $('#sres').innerHTML = searchResults(); return; }
  if (t.id === 'fcInc') { S.meta.fcInc = t.checked; rev++; save(); fcUpdate(); }
  if (t.id === 'dayNote') { setNote(+t.dataset.day, t.value); toast('Đã lưu ghi chú'); }
});
/* Mở app ở nhiều tab/cửa sổ: khi tab khác lưu dữ liệu, tab này nạp lại để lần lưu sau không ghi đè mất thay đổi. */
window.addEventListener('storage', e => {
  if (e.storageArea !== localStorage || (e.key !== KEY && e.key !== null)) return;
  S = load(); rev++;
  [...sheets].reverse().forEach(r => r.close());
  render(); toast('Dữ liệu vừa được cập nhật từ cửa sổ khác của app');
});
document.addEventListener('visibilitychange', () => { // qua ngày mới khi app vẫn mở
  if (document.hidden) return;
  const t = today();
  if (t !== ui.today) { if (ui.anchor === ui.today) ui.anchor = t; ui.today = t; if (!sheets.length) render(); }
});

/* ====================== Khởi động ====================== */
if (location.protocol.startsWith('http') && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* vẫn chạy được khi không có SW */ });
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
render();
if (location.search.includes('debug')) window.__app = { get S() { return S; }, ui, render, cashflow, renderHooks, charityTarget, charityYear, charityStreak, charityData, today, addMonths, dayOf, parts, migrate, lastClose: () => lastClose }; // chỉ để kiểm thử
})();
