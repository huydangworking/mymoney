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
const short = v => {
  const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toFixed(1).replace('.', ',') + 'tr';
  if (a >= 1e3) return Math.round(v / 1e3) + 'k';
  return String(v);
};
const digits = s => String(s || '').replace(/\D/g, '');

/* Ngày lưu dạng số ngày kể từ 1/1/1970 (UTC) để không lệch múi giờ. */
const DAY = 86400000;
const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const dayOf = (y, m, d) => Math.floor(Date.UTC(y, m - 1, d) / DAY);
const parts = day => { const d = new Date(day * DAY); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
const today = () => { const n = new Date(); return dayOf(n.getFullYear(), n.getMonth() + 1, n.getDate()); };
const dow = day => new Date(day * DAY).getUTCDay();
const fmtDate = day => { const p = parts(day); return `${p.d}/${p.m}/${p.y}`; };
const pad = n => String(n).padStart(2, '0');
const isoOf = day => { const p = parts(day); return `${p.y}-${pad(p.m)}-${pad(p.d)}`; };
const fromIso = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? dayOf(+m[1], +m[2], +m[3]) : null; };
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

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

/* ====================== Dữ liệu ====================== */
const DEFAULT_CATS = ['Đầu tư', 'Sinh hoạt', 'Sức khỏe', 'Tiêu sản', 'Công việc', 'Đi chơi', 'Khác'];
const empty = () => ({ ver: 2, nextId: 1, accounts: [], debts: [], ins: [], txns: [], subs: [], cats: [], notes: {}, last: {} });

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
  return Object.assign(empty(), o);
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
  const by = new Map();
  unpaidIns().forEach(i => by.set(i.day, (by.get(i.day) || 0) + remOf(i)));
  let cum = 0;
  for (const day of [...by.keys()].sort((a, b) => a - b)) {
    cum += by.get(day);
    if (cum > m) return { day, cum, short: cum - m };
  }
  return null;
}
function subOccurrences(until) {
  const out = [];
  for (const s of S.subs) {
    for (let k = 0; k < 240; k++) {
      const d = addMonths(s.nextDay, k * Math.max(1, s.period));
      if (d > until) break;
      out.push({ day: d, amount: s.amount, name: s.name });
    }
  }
  return out;
}
/* Dòng tiền theo tháng nếu không có thu nhập mới, và tổng hợp "sau X tháng". */
function cashflow(x) {
  const m = totalMoney(), t0 = today();
  const cutoff = addMonths(monthStart(t0), x + 1) - 1; // hết tháng (tháng hiện tại + x)
  const ins = unpaidIns();
  const lastDebt = ins.length ? Math.max(...ins.map(i => i.day)) : 0;
  const end = Math.max(lastDebt, cutoff);
  const items = [...ins.map(i => ({ day: i.day, amount: remOf(i), kind: 'debt' })), ...subOccurrences(end).map(s => ({ day: s.day, amount: s.amount, kind: 'sub' }))];
  const by = new Map();
  let startK = ymKey(t0);
  items.forEach(it => {
    const k = ymKey(it.day); if (k < startK) startK = k;
    const e = by.get(k) || { debt: 0, sub: 0 }; e[it.kind] += it.amount; by.set(k, e);
  });
  const cutK = ymKey(cutoff), endK = ymKey(end);
  const rows = []; let cum = 0;
  for (let k = startK; k <= endK; k = nextK(k)) {
    const e = by.get(k) || { debt: 0, sub: 0 }; cum += e.debt + e.sub;
    rows.push({ k, debt: e.debt, sub: e.sub, due: e.debt + e.sub, left: m - cum, inRange: k <= cutK });
  }
  const inR = rows.filter(r => r.inRange);
  const dueDebt = sum(inR, r => r.debt), dueSub = sum(inR, r => r.sub), total = dueDebt + dueSub;
  return { m, cutoff, cutK, rows, dueDebt, dueSub, total, after: m - total, debtLeft: sum(rows.filter(r => !r.inRange), r => r.debt), lastRow: rows.find(r => r.k === cutK) };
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
    S.txns.filter(t => t.type === 'DEBT_PAY' && ids.has(t.insId)).forEach(t => applyTxn(t, -1));
    S.txns = S.txns.filter(t => !(t.type === 'DEBT_PAY' && ids.has(t.insId)));
    S.ins = S.ins.filter(i => i.debtId !== id);
    S.debts = S.debts.filter(d => d.id !== id);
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
function saveIns(ins, { amount, day, later }) {
  commit(() => {
    ins.amount = amount; ins.day = day;
    if (later) S.ins.filter(x => x.debtId === ins.debtId && x.day > day && paidAmt(x) === 0).forEach(x => { x.amount = amount; });
  });
}
function saveTxn(old, t) {
  commit(() => {
    if (old) { applyTxn(old, -1); Object.assign(old, t); t = old; }
    else { t.id = nid(); t.created = Date.now(); S.txns.push(t); }
    applyTxn(t, 1);
    if (t.type !== 'TRANSFER') S.last[t.type] = t.cat;
  });
}
function deleteTxn(t) { commit(() => { applyTxn(t, -1); S.txns = S.txns.filter(x => x !== t); }); }
function saveSub(s) {
  commit(() => { if (!s.id) { s.id = nid(); S.subs.push(s); } else Object.assign(S.subs.find(x => x.id === s.id), s); });
}
function setNote(day, text) {
  text = (text || '').trim();
  if (text) S.notes[day] = text; else delete S.notes[day];
  save();
}
const allCats = () => [...DEFAULT_CATS.slice(0, -1), ...S.cats, 'Khác'];

/* ====================== Bottom sheet ====================== */
const sheets = [];
let pendingBack = 0, lastClose = 0;
function sheet({ title, body = '', actions = [], onMount }) {
  const el = document.createElement('div');
  el.className = 'scrim';
  el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="grab"></div><div class="shead"><h2>${esc(title)}</h2><button class="x" data-x aria-label="Đóng">✕</button></div><div class="sbody">${body}</div>${actions.length ? '<div class="sfoot"></div>' : ''}</div>`;
  const rec = { el, closed: false };
  rec.close = fromPop => {
    if (rec.closed) return;
    rec.closed = true; lastClose = Date.now(); el.remove();
    const i = sheets.indexOf(rec); if (i >= 0) sheets.splice(i, 1);
    document.documentElement.classList.toggle('lock', sheets.length > 0);
    if (!fromPop) { pendingBack++; history.back(); }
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
  sheets.push(rec); history.pushState({ sheet: 1 }, '');
  document.documentElement.classList.add('lock');
  if (onMount) onMount(el, rec);
  return rec;
}
window.addEventListener('popstate', () => {
  if (pendingBack > 0) { pendingBack--; return; }
  const top = sheets[sheets.length - 1]; if (top) top.close(true);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheets.length) sheets[sheets.length - 1].close(); });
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
  `<label class="fld"><span>${esc(label)}</span><input data-k="${key}" autocomplete="off" placeholder="${esc(ph)}" value="${esc(val)}"></label>`;
const dateField = (key, label, day) =>
  `<label class="fld"><span>${esc(label)}</span><input type="date" data-k="${key}" value="${isoOf(day)}"></label>`;
const accOptions = sel => S.accounts.map(a => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
function values(el) {
  const v = {};
  $$('[data-k]', el).forEach(i => { v[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.dataset.money !== undefined ? digits(i.value) : i.value; });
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
    body: `<div>${list.map(i => `<div class="payrow" style="margin-bottom:10px"><div class="grow"><b>${esc(debtName(i.debtId))}</b><div class="muted">Kỳ ${fmtDate(i.day)} • còn ${money(remOf(i))}</div></div><label class="fld"><span>Số tiền trả</span><input data-money data-pid="${i.id}" inputmode="numeric" class="mi" value="${fmtNum(remOf(i))}"></label></div>`).join('')}</div>
      <div class="kv"><span>Tổng trả</span><b id="ptotal"></b></div>
      <div><div class="lbl" style="margin-bottom:4px">Trừ từ tài khoản</div>
      ${S.accounts.map(a => `<label class="opt"><input type="radio" name="pay" value="${a.id}" ${a.id === sel ? 'checked' : ''}><span class="grow">${esc(a.name)}<span class="muted"> • ${money(a.balance)}</span></span></label>`).join('')}
      <label class="opt"><input type="radio" name="pay" value="" ${sel == null ? 'checked' : ''}><span class="grow">Không trừ vào tài khoản nào</span></label></div>
      <div class="err" id="perr"></div>`,
    onMount: el => {
      const read = () => list.map(i => ({ ins: i, amount: +digits($(`[data-pid="${i.id}"]`, el).value) || 0 }));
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
        const items = list.map(i => ({ ins: i, amount: +digits($(`[data-pid="${i.id}"]`, el).value) || 0 }));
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
    body: `<div class="kv"><span>Đã trả</span><b>${money(paid)}</b></div><div class="kv" style="margin-top:-8px"><span>Còn lại</span><b>${money(remOf(ins))}</b></div>` +
      moneyField('amount', 'Số tiền của kỳ này', ins.amount) + dateField('day', 'Ngày đến hạn', ins.day) +
      (hasLater ? '<label class="check"><input type="checkbox" data-k="later"> Áp dụng số tiền này cho cả các kỳ sau (chưa trả)</label>' : '') +
      (pays.length ? `<div><div class="lbl" style="margin-bottom:6px">Các khoản đã trả</div>${pays.map(t => `<div class="rec"><span>${fmtDate(t.day)} • ${acc(t.accId) ? esc(acc(t.accId).name) : 'không trừ tài khoản'} • <b>${money(t.amount)}</b></span><button class="link danger" data-undo="${t.id}">Hoàn tác</button></div>`).join('')}</div>` : '') +
      `<div class="err" id="ierr"></div><button class="link danger" data-del style="align-self:flex-start">Xóa kỳ này</button>`,
    onMount: (el, rec) => {
      $$('[data-undo]', el).forEach(b => { b.onclick = () => { undoPayment(+b.dataset.undo); rec.close(); toast('Đã hoàn tác, số dư được hoàn lại'); }; });
      $('[data-del]', el).onclick = () => {
        if (paid > 0) { $('#ierr', el).textContent = 'Kỳ này đã có khoản trả. Hãy hoàn tác các khoản trả trước khi xóa.'; return; }
        commit(() => { S.ins = S.ins.filter(i => i !== ins); }); rec.close();
      };
    },
    actions: [cancel, {
      label: 'Lưu', kind: 'primary', fn: el => {
        const v = values(el), amount = +v.amount || 0;
        if (amount < paid) { $('#ierr', el).textContent = `Số tiền không thể nhỏ hơn số đã trả (${money(paid)}).`; return false; }
        saveIns(ins, { amount, day: fromIso(v.day) ?? ins.day, later: !!v.later });
      },
    }],
  });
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
      `<div><div class="lbl" style="color:var(--ink);font-weight:650;margin-bottom:2px">${isNew ? 'Lịch trả hằng tháng' : 'Thêm các kỳ trả tiếp theo'}</div>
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
        else if (t.dataset.pa !== undefined) ph[+t.dataset.pa].amt = +digits(t.value) || 0;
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

function txnDialog(old, defDay) {
  if (!S.accounts.length) { toast('Hãy thêm ít nhất một tài khoản ở tab Tổng quan trước'); return; }
  const a0 = old && old.accId != null ? old.accId : S.accounts[0].id;
  const defCat = t => S.last[t] || (t === 'EXPENSE' ? 'Sinh hoạt' : 'Công việc');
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
        saveTxn(old, { type: v.type, amount, accId: +v.acc, toAccId: v.type === 'TRANSFER' ? +v.to : null, cat: v.type === 'TRANSFER' ? 'Chuyển tiền' : v.cat, note: v.note.trim(), day: fromIso(v.day) ?? today(), insId: null });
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
        : `<div><div class="lbl" style="margin-bottom:8px">Danh mục</div><div class="chips wrap">${allCats().map(c => `<button class="chip ${v.cat === c ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}<button class="chip" data-newcat>+ Mới</button></div>
           ${v.adding ? '<div class="row" style="margin-top:8px"><input class="fld" data-newname placeholder="Tên danh mục mới" style="flex:1;min-height:44px;border:1px solid var(--line);border-radius:12px;padding:0 12px;font:inherit;font-size:16px;background:var(--bg);color:var(--ink)"><button class="btn sm" data-addcat>Thêm</button></div>' : ''}</div>
           ${textField('note', 'Chi tiết (tùy chọn)', v.note, v.type === 'INCOME' ? 'VD: lương tháng 12, cổ tức' : 'VD: cổ phiếu, trả sữa, ăn vặt')}
           <label class="fld"><span>Tài khoản</span><select data-k="acc">${accOptions(+v.acc)}</select></label>`}
      ${dateField('day', 'Ngày', fromIso(v.day) ?? today())}
      ${old ? '<button class="link danger" data-del style="align-self:flex-start">Xóa giao dịch (hoàn lại số dư)</button>' : ''}`;
    const del = $('[data-del]', body);
    if (del) del.onclick = () => { deleteTxn(old); rec.close(); };
  };
  body.addEventListener('input', e => {
    const t = e.target, k = t.dataset && t.dataset.k;
    if (k) v[k] = k === 'amount' ? +digits(t.value) || 0 : t.value;
  });
  body.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.k; if (k && k !== 'amount') v[k] = e.target.value; });
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-type],[data-cat],[data-newcat],[data-addcat]'); if (!b) return;
    if (b.dataset.type) { v.type = b.dataset.type; if (v.type !== 'TRANSFER') v.cat = defCat(v.type); v.adding = false; draw(); }
    else if (b.dataset.cat !== undefined) { v.cat = b.dataset.cat; $$('[data-cat]', body).forEach(c => c.classList.toggle('on', c === b)); }
    else if (b.dataset.newcat !== undefined) { v.adding = true; draw(); const n = $('[data-newname]', body); if (n) n.focus(); }
    else if (b.dataset.addcat !== undefined) {
      const name = ($('[data-newname]', body).value || '').trim();
      if (!name) { toast('Hãy nhập tên danh mục'); return; }
      if (!allCats().some(c => c.toLowerCase() === name.toLowerCase())) { S.cats.push(name); save(); }
      v.cat = allCats().find(c => c.toLowerCase() === name.toLowerCase()); v.adding = false; draw();
    }
  });
  draw();
  if (!old) { const a = $('[data-k=amount]', body); if (a) a.focus(); }
}

function noteDialog(day) {
  sheet({
    title: `Ghi chú ${dayLabel(day).toLowerCase()} (${fmtDate(day)})`,
    body: `<label class="fld"><span>Điều đặc biệt / cần nhớ về tài chính trong ngày</span><textarea data-k="note" rows="4" placeholder="VD: nhận lương, chi lớn để sửa xe...">${esc(S.notes[day] || '')}</textarea></label>`,
    actions: [cancel, { label: 'Lưu', kind: 'primary', fn: el => { setNote(day, values(el).note); render(); } }],
  });
}

function subDialog(s) {
  const cur = s || { name: '', amount: 0, nextDay: today() + 30, period: 12 };
  let period = cur.period;
  sheet({
    title: s ? 'Sửa gia hạn' : 'Thêm gia hạn phần mềm',
    body: textField('name', 'Tên phần mềm', cur.name, 'VD: CapCut') + moneyField('amount', 'Số tiền mỗi lần gia hạn', cur.amount) +
      `<div><div class="lbl" style="margin-bottom:8px">Chu kỳ gia hạn</div><div class="chips" id="per">${[1, 3, 6, 12].map(n => `<button class="chip ${n === period ? 'on' : ''}" data-p="${n}">${n} tháng</button>`).join('')}</div></div>` +
      dateField('day', 'Ngày gia hạn tới', cur.nextDay) +
      (s ? '<button class="link danger" data-del style="align-self:flex-start">Xóa</button>' : ''),
    onMount: (el, rec) => {
      $('#per', el).onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; period = +b.dataset.p; $$('#per .chip', el).forEach(c => c.classList.toggle('on', c === b)); };
      const del = $('[data-del]', el);
      if (del) del.onclick = () => { commit(() => { S.subs = S.subs.filter(x => x.id !== cur.id); }); rec.close(); };
    },
    actions: [cancel, {
      label: 'Lưu', kind: 'primary', fn: el => {
        const v = values(el);
        if (!v.name.trim()) { toast('Hãy nhập tên'); return false; }
        saveSub({ id: cur.id, name: v.name.trim(), amount: +v.amount || 0, period, nextDay: fromIso(v.day) ?? cur.nextDay });
      },
    }],
  });
}

/* Xóa toàn bộ dữ liệu: hai bước, bước hai phải gõ chữ XOA. */
function wipeFlow() {
  const info = `${S.accounts.length} tài khoản, ${S.debts.length} khoản nợ, ${S.txns.length} giao dịch, ${S.subs.length} gia hạn`;
  sheet({
    title: 'Xóa toàn bộ dữ liệu?',
    body: `<p>Bạn sắp xóa <b>${esc(info)}</b> cùng mọi ghi chú. Việc này <b>không thể hoàn tác</b> và app không có bản sao lưu.</p>`,
    actions: [{ label: 'Giữ lại dữ liệu', kind: 'primary' }, {
      label: 'Tiếp tục', kind: 'danger', fn: () => {
        sheet({
          title: 'Xác nhận lần cuối',
          body: '<label class="fld"><span>Gõ chữ <b>XOA</b> để xác nhận xóa vĩnh viễn</span><input data-k="c" autocomplete="off" autocapitalize="characters" placeholder="XOA"></label>',
          onMount: (el, rec) => {
            const b = rec.acts[1].btn; b.disabled = true;
            $('[data-k=c]', el).addEventListener('input', e => { b.disabled = e.target.value.trim().toUpperCase() !== 'XOA'; });
          },
          actions: [{ label: 'Hủy', kind: 'primary' }, { label: 'Xóa vĩnh viễn', kind: 'danger', fn: () => { S = empty(); ui.open = new Set(); commit(); toast('Đã xóa toàn bộ dữ liệu'); } }],
        });
      },
    }],
  });
}

/* ====================== Màn hình ====================== */
const ui = { tab: 'dash', debtMode: 'period', open: new Set(), openInit: false, range: 'day', anchor: today(), limit: 60, fcMonths: 3, today: today() };
const kv = (l, v, cls = '') => `<div class="kv"><span>${l}</span><b class="${cls}">${v}</b></div>`;
const CHEV = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

function dayStats(s, e) {
  let inc = 0, exp = 0, debt = 0;
  for (const t of S.txns) {
    if (t.day < s || t.day > e) continue;
    if (t.type === 'INCOME') inc += t.amount; else if (t.type === 'EXPENSE') exp += t.amount; else if (t.type === 'DEBT_PAY') debt += t.amount;
  }
  return { inc, exp, debt };
}

function viewDash() {
  const m = totalMoney(), rem = totalRem(), nx = nextDue(), sf = shortfall(m), fd = freeDay(), t0 = today();
  let h = `<header class="hdr"><h1>Tổng quan</h1></header>
  <section class="card hero"><span class="lbl">Tổng tiền</span><div class="big">${money(m)}</div>
    <div class="two"><div><span class="lbl">Nợ còn lại</span><b>${money(rem)}</b></div><div><span class="lbl">Tiền ròng (tiền − nợ)</span><b class="${m - rem < 0 ? 'neg' : ''}">${money(m - rem)}</b></div></div></section>`;
  if (!S.accounts.length && !S.debts.length && !S.txns.length) {
    h += `<section class="card"><div class="empty"><b>Chào mừng đến MyMoney</b>Bắt đầu bằng cách thêm tài khoản (ví, ngân hàng) với số dư hiện tại, sau đó thêm các khoản nợ nếu có.</div>
      <button class="btn block" data-act="addAcc">+ Thêm tài khoản</button><button class="btn ghost block" style="margin-top:8px" data-act="addDebt">+ Thêm khoản nợ</button></section>`;
  }
  if (sf) h += `<section class="card warn"><b>⚠️ Có nguy cơ thiếu tiền</b><p style="margin-top:6px">Đến ngày ${fmtDate(sf.day)}, tổng nợ cộng dồn ${money(sf.cum)} vượt tiền đang có ${money(m)}, thiếu ${money(sf.short)} (chưa tính thu nhập sắp tới).</p></section>`;
  if (nx) {
    const over = nx.day < t0;
    h += `<section class="card ${over ? 'warn' : ''}"><div class="between"><div><span class="lbl">Kỳ trả tiếp theo</span><b style="font-size:18px">${fmtDate(nx.day)}</b><span class="${over ? 'neg' : 'muted'}" style="display:block">${dueLabel(nx.day)}</span></div><b class="nw" style="font-size:20px">${money(nx.total)}</b></div>
      <div style="margin:10px 0 12px">${nx.items.map(i => kv(esc(debtName(i.debtId)), money(remOf(i)))).join('')}</div>
      <button class="btn block" data-act="payDay" data-day="${nx.day}">Trả kỳ này</button></section>`;
  }
  if (fd != null) {
    const mo = monthsBetween(t0, fd);
    h += `<section class="card between"><div><span class="lbl">Dự kiến hết nợ</span><b>${fmtDate(fd)}</b></div><span class="muted">${mo <= 0 ? 'trong tháng này' : `còn khoảng ${mo} tháng`}</span></section>`;
  }
  const ts = dayStats(t0, t0);
  if (S.accounts.length) h += `<button class="item" data-act="goToday" style="margin-bottom:12px"><span class="grow"><span class="lbl">Hôm nay</span><b class="pos">+${money(ts.inc)}</b> <span class="muted">thu</span> &nbsp; <b class="neg">-${money(ts.exp)}</b> <span class="muted">chi</span></span><span class="muted">Xem ›</span></button>`;
  h += `<div class="sec"><h2>Tài khoản</h2><button class="link" data-act="addAcc">+ Thêm</button></div><div class="list">` +
    S.accounts.map(a => `<button class="item" data-act="editAcc" data-id="${a.id}"><span class="grow">${esc(a.name)}${a.include ? '' : '<span class="muted" style="display:block">Không tính vào tổng</span>'}</span><span class="amt ${a.balance < 0 ? 'neg' : ''}">${money(a.balance)}</span></button>`).join('') + '</div>';
  return h;
}

/* --- Lịch nợ --- */
function insLine(i, withName) {
  const paid = paidAmt(i), r = Math.max(0, i.amount - paid), done = r === 0;
  const over = !done && i.day < today();
  const title = withName ? esc(debtName(i.debtId)) : fmtDate(i.day);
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
  const head = `<div class="top"><div class="grow"><div class="t1">${fmtDate(day)}</div><div class="t2 ${over ? 'neg' : ''}">${done ? 'Đã trả' : dueLabel(day)}</div></div><div class="tot">${done ? '✓' : money(rem)}</div>${CHEV}</div>`;
  const body = items.map(i => insLine(i, true)).join('') + (unpaid.length > 1 ? `<div class="pfoot"><button class="btn block" data-act="payDay" data-day="${day}">Trả cả kỳ (${money(rem)})</button></div>` : '');
  return pcard('d' + day, isNext ? 'next' : over ? 'over' : '', head, body);
}
function viewDebt() {
  const nx = nextDue(), rem = totalRem(), fd = freeDay();
  let h = `<header class="hdr"><h1>Lịch nợ</h1><button class="btn sm" data-act="addDebt">+ Khoản nợ</button></header>`;
  if (!S.debts.length) return h + `<section class="card"><div class="empty"><b>Chưa có khoản nợ nào</b>Thêm khoản nợ, app sẽ tự sinh lịch trả hằng tháng. Nợ đổi số tiền theo giai đoạn thì chia thành nhiều đợt.</div><button class="btn block" data-act="addDebt">+ Thêm khoản nợ</button></section>`;
  if (!ui.openInit) { ui.openInit = true; if (nx) ui.open.add('d' + nx.day); }
  h += `<p class="sumline">Còn phải trả <b>${money(rem)}</b>${fd ? ` • đến ${fmtDate(fd)}` : ' • đã hết nợ 🎉'}</p>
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
      const head = `<div class="top"><div class="grow"><div class="t1">${esc(d.name)}</div><div class="t2">${nxt ? `Kỳ tới ${fmtDate(nxt.day)} • ${money(remOf(nxt))}` : list.length ? 'Đã trả hết' : 'Chưa có kỳ nào'}</div></div><div class="tot">${money(r)}</div>${CHEV}</div><div class="prog"><i style="width:${pct}%"></i></div><div class="t2" style="margin-top:4px">Đã trả ${pct}% • ${dn.length}/${list.length} kỳ</div>`;
      const body = un.map(i => insLine(i, false)).join('') + (dn.length ? pcard('p' + d.id, '', `<div class="top"><div class="grow"><div class="t2">Đã trả ${dn.length} kỳ</div></div>${CHEV}</div>`, dn.map(i => insLine(i, false)).join('')) : '') + `<div class="pfoot"><button class="btn ghost" data-act="editDebt" data-id="${d.id}">Sửa / thêm kỳ</button></div>`;
      return pcard('b' + d.id, '', head, body);
    }).join('');
  }
  return h;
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
function viewTxn() {
  const [s, e, label] = range();
  const list = S.txns.filter(t => t.day >= s && t.day <= e).sort((a, b) => b.day - a.day || b.created - a.created);
  const st = dayStats(s, e), net = st.inc - st.exp - st.debt;
  const isNow = ui.range === 'day' ? ui.anchor === today() : today() >= s && today() <= e;
  let h = `<header class="hdr"><h1>Thu chi</h1><div class="row">${isNow ? '' : '<button class="btn sm ghost" data-act="rToday">Hôm nay</button>'}<button class="btn sm" data-act="addTxn">+ Thêm</button></div></header>
  <div class="seg">${[['day', 'Ngày'], ['week', 'Tuần'], ['month', 'Tháng'], ['year', 'Năm']].map(([k, l]) => `<button class="${ui.range === k ? 'on' : ''}" data-act="range" data-r="${k}">${l}</button>`).join('')}</div>
  <div class="pnav"><button class="sq" data-act="rPrev" aria-label="Trước">‹</button><div class="lab">${esc(label)}</div><button class="sq" data-act="rNext" aria-label="Sau">›</button></div>
  <section class="card">${kv('Thu', '+' + money(st.inc), 'pos')}${kv('Chi', '-' + money(st.exp))}${st.debt ? kv('Trả nợ', '-' + money(st.debt)) : ''}<div style="border-top:1px solid var(--line);margin:6px 0 2px"></div>${kv('Chênh lệch', money(net), net < 0 ? 'neg' : net > 0 ? 'pos' : '')}</section>`;
  if (ui.range === 'day') {
    h += `<section class="card"><h3>Ghi chú tài chính hôm nay</h3><textarea class="notebox" id="dayNote" data-day="${s}" placeholder="Có gì đặc biệt hoặc cần nhớ về tiền trong ngày...">${esc(S.notes[s] || '')}</textarea></section>`;
  } else {
    const cat = type => {
      const m = new Map(); list.filter(t => t.type === type).forEach(t => m.set(t.cat || 'Khác', (m.get(t.cat || 'Khác') || 0) + t.amount));
      return [...m.entries()].sort((a, b) => b[1] - a[1]);
    };
    const block = (title, arr, cls) => arr.length ? `<section class="card"><h3>${title}</h3>${arr.map(([c, v]) => `<div class="cbar"><div class="between"><span>${esc(c)}</span><b>${money(v)}</b></div><div class="bar ${cls}"><i style="width:${Math.max(3, Math.round(v / arr[0][1] * 100))}%"></i></div></div>`).join('')}</section>` : '';
    h += block('Chi theo danh mục', cat('EXPENSE'), '') + block('Thu theo danh mục', cat('INCOME'), 'inc');
  }
  // Danh sách theo ngày (gồm cả ngày chỉ có ghi chú)
  const byDay = new Map(); list.forEach(t => { const a = byDay.get(t.day); if (a) a.push(t); else byDay.set(t.day, [t]); });
  if (ui.range !== 'day') Object.keys(S.notes).map(Number).filter(d => d >= s && d <= e).forEach(d => { if (!byDay.has(d)) byDay.set(d, []); });
  const days = [...byDay.keys()].sort((a, b) => b - a);
  if (!list.length && !days.length) h += `<div class="empty">Chưa có giao dịch ${ui.range === 'day' ? 'trong ngày này' : 'trong kỳ này'}.<br>Bấm + để ghi thu/chi.</div>`;
  let shown = 0, more = false;
  for (const day of days) {
    if (shown >= ui.limit) { more = true; break; }
    const items = byDay.get(day);
    if (ui.range !== 'day') {
      const ds = dayStats(day, day);
      h += `<div class="dayh"><button class="dtitle" data-act="dayNote" data-day="${day}">${dayLabel(day)}<small>${S.notes[day] ? '📝' : '✎'}</small></button><span class="dnet">${ds.inc ? '+' + short(ds.inc) + ' ' : ''}${ds.exp ? '-' + short(ds.exp) : ''}</span></div>`;
      if (S.notes[day]) h += `<div class="dnote">${esc(S.notes[day])}</div>`;
    }
    if (items.length) h += '<div class="list">' + items.map(txRow).join('') + '</div>';
    shown += items.length || 1;
  }
  if (more) h += `<button class="btn ghost more" data-act="more">Hiện thêm</button>`;
  return h;
}
function txRow(x) {
  const from = acc(x.accId) ? acc(x.accId).name : x.type === 'DEBT_PAY' ? 'không trừ tài khoản' : '(đã xóa)', to = acc(x.toAccId) ? acc(x.toAccId).name : '(đã xóa)';
  const title = x.type === 'TRANSFER' ? `Chuyển ${esc(from)} → ${esc(to)}` : esc(x.cat || 'Khác');
  const sub = [x.type === 'TRANSFER' ? '' : esc(from), esc(x.note)].filter(Boolean).join(' • ');
  const sign = x.type === 'INCOME' ? '+' : x.type === 'TRANSFER' ? '' : '-';
  return `<button class="item" data-act="editTxn" data-id="${x.id}"><span class="grow"><b>${title}</b>${sub ? `<span class="muted" style="display:block">${sub}</span>` : ''}</span><span class="amt ${x.type === 'INCOME' ? 'pos' : x.type === 'TRANSFER' ? '' : 'neg'}">${sign}${money(x.amount)}</span></button>`;
}

/* --- Dự báo --- */
function fcResult() {
  const x = ui.fcMonths, c = cashflow(x), cp = parts(c.cutoff);
  return `<div class="res">${kv('Tính đến hết', `tháng ${cp.m}/${cp.y}`)}
    ${kv(`Phải trả trong ${x} tháng tới`, money(c.total))}
    ${c.dueSub ? `<div class="muted" style="margin:-4px 0 4px">Nợ ${money(c.dueDebt)} + gia hạn phần mềm ${money(c.dueSub)}</div>` : ''}
    <div class="rbig ${c.after < 0 ? 'bad' : ''}"><span class="lbl">Tiền còn lại sau ${x} tháng</span><b>${money(c.after)}</b>${c.after < 0 ? `<span class="muted">Thiếu ${money(-c.after)} nếu không có thu nhập mới</span>` : ''}</div>
    ${c.lastRow ? kv(`Riêng tháng ${fmtYM(c.cutK)} phải trả`, money(c.lastRow.due)) : ''}
    ${kv('Nợ còn lại sau mốc đó', money(c.debtLeft))}</div>`;
}
function fcRest() {
  const c = cashflow(ui.fcMonths);
  if (!c.rows.length) return '<section class="card"><div class="empty">Chưa có khoản nợ hay gia hạn nào để dự báo.</div></section>';
  const max = Math.max(1, ...c.rows.map(r => r.due));
  const pk = c.rows.reduce((a, b) => (b.due > a.due ? b : a));
  const lastIn = c.rows.filter(r => r.inRange).length - 1;
  return `<section class="card"><h3>Dòng tiền từng tháng (nếu không có thu nhập mới)</h3><p class="muted" style="margin:-6px 0 8px">Tiền hiện có ${money(c.m)}. Phần tô màu là các tháng nằm trong ${ui.fcMonths} tháng đã chọn.</p>
    <table class="ft"><thead><tr><th>Tháng</th><th>Phải trả</th><th>Còn lại</th></tr></thead><tbody>${c.rows.map((r, i) => `<tr class="${r.inRange ? 'in' : ''} ${i === lastIn ? 'cut' : ''}"><td>${fmtYM(r.k)}${r.sub ? `<small>${r.debt ? `nợ ${fmtNum(r.debt)} + ` : ''}gia hạn ${fmtNum(r.sub)}</small>` : ''}</td><td>${money(r.due)}</td><td class="${r.left < 0 ? 'neg' : ''}" style="${r.left < 0 ? 'font-weight:700' : ''}">${money(r.left)}</td></tr>`).join('')}</tbody></table></section>
  <section class="card"><h3>Phải trả mỗi tháng</h3><div class="chart">${c.rows.map(r => `<div class="col ${r.inRange ? '' : 'out'}"><span>${short(r.due)}</span><i style="height:${Math.max(2, Math.round(110 * r.due / max))}px"></i><span>${fmtYM(r.k)}</span></div>`).join('')}</div><p class="muted" style="margin-top:6px">Tháng nặng nhất: ${fmtYM(pk.k)} (${money(pk.due)})</p></section>`;
}
function viewForecast() {
  const x = ui.fcMonths, stats = byDebtStats().filter(s => s.rem > 0), tr = totalRem();
  let h = `<header class="hdr"><h1>Dự báo</h1></header>
  <section class="card" id="fcCard"><h3>Sau bao nhiêu tháng?</h3>
    <div class="chips fit" id="fcChips">${[1, 3, 6, 12].map(n => `<button class="chip ${n === x ? 'on' : ''}" data-act="fcSet" data-n="${n}" aria-label="${n} tháng">${n}</button>`).join('')}</div>
    <label class="fcother"><span>Hoặc nhập số tháng khác</span><span class="row"><input id="fcIn" inputmode="numeric" value="${x}" aria-label="Số tháng"><span>tháng</span></span></label>
    <div id="fcRes">${fcResult()}</div></section><div id="fcRest">${fcRest()}</div>`;
  if (stats.length) h += `<section class="card"><h3>Nợ còn lại theo khoản</h3>${stats.sort((a, b) => b.rem - a.rem).map(s => `<div class="cbar"><div class="between"><span>${esc(s.d.name)}</span><b>${money(s.rem)}</b></div><div class="bar"><i style="width:${Math.max(3, Math.round(s.rem / Math.max(1, tr) * 100))}%"></i></div></div>`).join('')}</section>`;
  const pm = sum(S.subs, s => Math.floor(s.amount / Math.max(1, s.period))), py = sum(S.subs, s => Math.floor(s.amount * 12 / Math.max(1, s.period)));
  h += `<div class="sec"><h2>Gia hạn phần mềm</h2><button class="link" data-act="addSub">+ Thêm</button></div>`;
  if (S.subs.length) h += `<section class="card">${kv('Quy ra mỗi tháng', money(pm))}${kv('Mỗi năm', money(py))}</section>`;
  h += '<div class="list">' + S.subs.slice().sort((a, b) => a.nextDay - b.nextDay).map(s => {
    const near = s.nextDay - today() <= 30;
    return `<div class="item" style="flex-direction:column;align-items:stretch;gap:4px"><button class="item" style="border:0;padding:0;min-height:48px" data-act="editSub" data-id="${s.id}"><span class="grow"><b>${esc(s.name)}</b><span class="${near ? 'neg' : 'muted'}" style="display:block;font-size:13px">Gia hạn ${fmtDate(s.nextDay)} • ${dueLabel(s.nextDay)} • mỗi ${s.period} tháng</span></span><span class="amt">${money(s.amount)}</span></button>${near ? `<button class="link" style="align-self:flex-start;padding:0" data-act="renewSub" data-id="${s.id}">Đã gia hạn, dời sang kỳ sau</button>` : ''}</div>`;
  }).join('') + '</div>' + (S.subs.length ? '' : '<p class="muted">Chưa có mục nào. Thêm để nhận biết sắp đến hạn gia hạn.</p>');
  h += `<div class="sec"><h2>Cài đặt</h2></div><section class="card"><p class="muted" style="margin-bottom:12px">Dữ liệu chỉ nằm trong trình duyệt trên thiết bị này, không gửi đi đâu. Xóa dữ liệu duyệt web, gỡ app hoặc đổi máy sẽ làm mất dữ liệu.</p><button class="btn danger block" data-act="wipe">Xóa toàn bộ dữ liệu</button></section>`;
  return h;
}
function fcUpdate() {
  $('#fcRes').innerHTML = fcResult(); $('#fcRest').innerHTML = fcRest();
  $$('#fcChips .chip').forEach(b => b.classList.toggle('on', +b.dataset.n === ui.fcMonths));
}

const VIEWS = { dash: viewDash, debt: viewDebt, txn: viewTxn, fc: viewForecast };
function render() {
  const view = $('#view'), same = view.dataset.tab === ui.tab, y = same ? window.scrollY : 0;
  view.dataset.tab = ui.tab; view.innerHTML = VIEWS[ui.tab]();
  $$('#nav button').forEach(b => { const on = b.dataset.tab === ui.tab; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  window.scrollTo(0, y);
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
    case 'goToday': ui.tab = 'txn'; ui.range = 'day'; ui.anchor = today(); render(); window.scrollTo(0, 0); break;
    case 'payDay': payDialog(S.ins.filter(i => i.day === +el.dataset.day), `Trả kỳ ${fmtDate(+el.dataset.day)}`); break;
    case 'payOne': payDialog([insById(id)], 'Trả nợ'); break;
    case 'editIns': insDialog(insById(id)); break;
    case 'addDebt': debtDialog(null); break;
    case 'editDebt': debtDialog(S.debts.find(d => d.id === id)); break;
    case 'dmode': ui.debtMode = el.dataset.m; render(); break;
    case 'range': ui.range = el.dataset.r; ui.limit = 60; render(); break;
    case 'rPrev': shiftRange(-1); render(); break;
    case 'rNext': shiftRange(1); render(); break;
    case 'rToday': ui.anchor = today(); ui.limit = 60; render(); break;
    case 'more': ui.limit += 60; render(); break;
    case 'addTxn': txnDialog(null, ui.range === 'day' ? ui.anchor : undefined); break;
    case 'editTxn': {
      const t = S.txns.find(x => x.id === id);
      if (t.type === 'DEBT_PAY') {
        sheet({ title: 'Khoản trả nợ', body: `<p>${esc(t.note)}</p><div class="kv"><span>Số tiền</span><b>${money(t.amount)}</b></div><div class="kv"><span>Ngày</span><b>${fmtDate(t.day)}</b></div><p class="muted">Hoàn tác sẽ hoàn lại tiền vào tài khoản và mở lại phần nợ của kỳ đó.</p>`, actions: [{ label: 'Đóng', kind: 'ghost' }, { label: 'Hoàn tác khoản trả', kind: 'danger', fn: () => { undoPayment(t.id); toast('Đã hoàn tác'); } }] });
      } else txnDialog(t);
      break;
    }
    case 'dayNote': noteDialog(+el.dataset.day); break;
    case 'fcSet': ui.fcMonths = +el.dataset.n; $('#fcIn').value = ui.fcMonths; fcUpdate(); break;
    case 'addSub': subDialog(null); break;
    case 'editSub': subDialog(S.subs.find(s => s.id === id)); break;
    case 'renewSub': { const s = S.subs.find(x => x.id === id); commit(() => { s.nextDay = addMonths(s.nextDay, s.period); }); break; }
    case 'wipe': wipeFlow(); break;
  }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'fcIn') { // nhập số tháng tùy ý, cập nhật kết quả ngay mà không mất con trỏ
    t.value = digits(t.value).slice(0, 3);
    const n = Math.min(120, Math.max(1, +t.value || 0));
    if (+t.value >= 1) { ui.fcMonths = n; fcUpdate(); }
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'fcIn') { t.value = ui.fcMonths; }
  if (t.id === 'dayNote') { setNote(+t.dataset.day, t.value); toast('Đã lưu ghi chú'); }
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
if (location.search.includes('debug')) window.__app = { get S() { return S; }, ui, render, cashflow, lastClose: () => lastClose }; // chỉ để kiểm thử
})();
