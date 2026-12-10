(() => {
'use strict';

/* ====================== Tiện ích ====================== */
const KEY = 'mymoney_data_v1', SKEY = 'mymoney_settings_v1';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);

let hide = false; // đồng bộ với cài đặt, dùng cho mm()
const money = v => {
  const s = String(Math.abs(Math.round(v)));
  return (v < 0 ? '-' : '') + s.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + 'đ';
};
const mm = v => (hide ? '••••••' : money(v));
const short = v => {
  if (hide) return '•';
  const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toFixed(1).replace('.', ',') + 'tr';
  if (a >= 1e3) return Math.round(v / 1e3) + 'k';
  return String(v);
};

/* Ngày lưu dạng số ngày kể từ 1/1/1970 (UTC) để tránh lệch múi giờ. */
const DAY = 86400000;
const dayOf = (y, m, d) => Math.floor(Date.UTC(y, m - 1, d) / DAY);
const parts = day => { const d = new Date(day * DAY); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
const today = () => { const n = new Date(); return dayOf(n.getFullYear(), n.getMonth() + 1, n.getDate()); };
const fmtDate = day => { const p = parts(day); return `${p.d}/${p.m}/${p.y}`; };
const pad = n => String(n).padStart(2, '0');
const isoOf = day => { const p = parts(day); return `${p.y}-${pad(p.m)}-${pad(p.d)}`; };
const fromIso = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? dayOf(+m[1], +m[2], +m[3]) : null; };
const addMonths = (day, n) => {
  const p = parts(day), t = p.y * 12 + (p.m - 1) + n;
  const y = Math.floor(t / 12), m = t % 12 + 1;
  const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return dayOf(y, m, Math.min(p.d, dim));
};
const ymKey = day => { const p = parts(day); return p.y * 100 + p.m; };
const fmtYM = k => `${k % 100}/${Math.floor(k / 100)}`;
const dueLabel = day => {
  const d = day - today();
  return d === 0 ? 'Hôm nay' : d > 0 ? `Còn ${d} ngày` : `Quá hạn ${-d} ngày`;
};
const monthsBetween = (a, b) => {
  const p = parts(a), q = parts(b);
  return (q.y - p.y) * 12 + (q.m - p.m) - (q.d < p.d ? 1 : 0);
};

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

/* ====================== Dữ liệu ====================== */
const empty = () => ({ nextId: 1, accounts: [], debts: [], ins: [], txns: [], subs: [], funds: [] });
function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { /* bị chặn lưu trữ */ }
  if (raw) {
    try { return Object.assign(empty(), JSON.parse(raw)); }
    catch (e) {
      // Dữ liệu hỏng: giữ bản sao để không bị ghi đè mất.
      try { localStorage.setItem(KEY + '_corrupt_' + Date.now(), raw); } catch (_) { /* bỏ qua */ }
      setTimeout(() => toast('Dữ liệu cũ bị lỗi, đã giữ bản sao dự phòng trong bộ nhớ trình duyệt.'), 500);
    }
  }
  return empty();
}
function loadSettings() {
  try { return Object.assign({ hide: false, pinHash: null, pinSalt: null, fails: 0, lockUntil: 0 }, JSON.parse(localStorage.getItem(SKEY) || '{}')); }
  catch (e) { return { hide: false, pinHash: null, pinSalt: null, fails: 0, lockUntil: 0 }; }
}
let S = load();
let ST = loadSettings();
hide = !!ST.hide;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast('Không lưu được dữ liệu: ' + e.message); }
}
function saveSettings() {
  try { localStorage.setItem(SKEY, JSON.stringify(ST)); } catch (e) { /* bỏ qua */ }
}
const nid = () => S.nextId++;
const commit = () => { save(); render(); };
const acc = id => S.accounts.find(a => a.id === id);
const debtName = id => (S.debts.find(d => d.id === id) || {}).name || 'Nợ';

/* ====================== Tính toán ====================== */
const up = L => L.filter(i => !i.paid && i.amount > 0);
const totalMoney = () => sum(S.accounts.filter(a => a.include), a => a.balance);
const remaining = L => sum(up(L), i => i.amount);
function nextDue(L) {
  const u = up(L); if (!u.length) return null;
  const day = Math.min(...u.map(i => i.day));
  const items = u.filter(i => i.day === day);
  return { day, total: sum(items, i => i.amount), items };
}
const freeDay = L => { const u = up(L); return u.length ? Math.max(...u.map(i => i.day)) : null; };
function shortfall(m, L) {
  const by = new Map();
  up(L).forEach(i => by.set(i.day, (by.get(i.day) || 0) + i.amount));
  let cum = 0;
  for (const day of [...by.keys()].sort((a, b) => a - b)) {
    cum += by.get(day);
    if (cum > m) return { day, cum, short: cum - m };
  }
  return null;
}
function monthly(L) {
  const mp = new Map();
  up(L).forEach(i => { const k = ymKey(i.day); mp.set(k, (mp.get(k) || 0) + i.amount); });
  return [...mp.entries()].sort((a, b) => a[0] - b[0]);
}
function leftAfter(L) {
  const ms = monthly(L); let left = sum(ms, x => x[1]);
  return ms.map(([k, a]) => { left -= a; return [k, left]; });
}
function byDebt(L) {
  const m = new Map();
  up(L).forEach(i => { const e = m.get(i.debtId) || { n: 0, sum: 0 }; e.n++; e.sum += i.amount; m.set(i.debtId, e); });
  return m;
}
function simulate(m, L, sel, override) {
  const rs = sum(up(L).filter(i => sel.has(i.debtId)), i => i.amount);
  const payoff = override == null ? rs : override;
  const rest = L.filter(i => !sel.has(i.debtId));
  const after = m - payoff;
  const peak = l => Math.max(0, ...monthly(l).map(x => x[1]));
  return { rs, payoff, saved: rs - payoff, after, can: after >= 0, peakB: peak(L), peakA: peak(rest), freeB: freeDay(L), freeA: freeDay(rest), sf: shortfall(after, rest) };
}

/* ====================== Thao tác ====================== */
function adjust(id, delta) { const a = acc(id); if (a) a.balance += delta; }
function applyTxn(t, sign) {
  const a = t.amount * sign;
  if (t.type === 'INCOME') adjust(t.accId, a);
  else if (t.type === 'EXPENSE' || t.type === 'DEBT_PAY') adjust(t.accId, -a);
  else if (t.type === 'TRANSFER') { adjust(t.accId, -a); adjust(t.toAccId, a); }
}
function saveAccount(a) {
  if (!a.id) { a.id = nid(); S.accounts.push(a); }
  else Object.assign(acc(a.id), a);
  commit();
}
function deleteAccount(id) { S.accounts = S.accounts.filter(a => a.id !== id); commit(); }
function saveFund(f) {
  if (!f.id) { f.id = nid(); S.funds.push(f); } else Object.assign(S.funds.find(x => x.id === f.id), f);
  commit();
}
function saveDebt(existing, name, startDay, count, amount) {
  let d = existing && S.debts.find(x => x.id === existing.id);
  if (!d) { d = { id: nid(), name }; S.debts.push(d); } else d.name = name;
  if (count > 0 && amount > 0) {
    for (let i = 0; i < Math.min(count, 120); i++) {
      const day = addMonths(startDay, i);
      const old = S.ins.find(x => x.debtId === d.id && x.day === day);
      if (!old) S.ins.push({ id: nid(), debtId: d.id, day, amount, paid: false, paidDay: null, accId: null });
      else if (!old.paid) old.amount = amount;
    }
  }
  commit();
}
function deleteDebt(id) {
  S.debts = S.debts.filter(d => d.id !== id);
  S.ins = S.ins.filter(i => i.debtId !== id);
  commit();
}
function payIns(ids, accId, day) {
  for (const id of ids) {
    const ins = S.ins.find(i => i.id === id);
    if (!ins || ins.paid) continue;
    ins.paid = true; ins.paidDay = day; ins.accId = accId;
    if (accId != null) {
      adjust(accId, -ins.amount);
      S.txns.push({ id: nid(), type: 'DEBT_PAY', amount: ins.amount, accId, toAccId: null, cat: 'Trả nợ', note: `${debtName(ins.debtId)} - kỳ ${fmtDate(ins.day)}`, day, insId: ins.id, created: Date.now() });
    }
  }
  commit();
}
function undoPaid(ids) {
  for (const id of ids) {
    const ins = S.ins.find(i => i.id === id);
    if (!ins || !ins.paid) continue;
    const t = S.txns.find(x => x.insId === id);
    if (t) { if (t.accId != null) adjust(t.accId, t.amount); S.txns = S.txns.filter(x => x !== t); }
    ins.paid = false; ins.paidDay = null; ins.accId = null;
  }
  commit();
}
function saveTxn(old, t) {
  if (old) { applyTxn(old, -1); Object.assign(old, t); t = old; }
  else { t.id = nid(); t.created = Date.now(); S.txns.push(t); }
  applyTxn(t, 1);
  commit();
}
function deleteTxn(t) { applyTxn(t, -1); S.txns = S.txns.filter(x => x !== t); commit(); }
function saveSub(s) {
  if (!s.id) { s.id = nid(); S.subs.push(s); } else Object.assign(S.subs.find(x => x.id === s.id), s);
  commit();
}
function seedFromSheet() {
  const sd = window.MYMONEY_SEED; if (!sd) return;
  sd.accounts.forEach(([name, balance, include]) => S.accounts.push({ id: nid(), name, balance, include }));
  const start = dayOf(...sd.start);
  sd.debts.forEach(([name, amounts]) => {
    const d = { id: nid(), name }; S.debts.push(d);
    amounts.forEach((amount, i) => {
      if (amount <= 0) return;
      const first = i === 0 && sd.paidFirst;
      S.ins.push({ id: nid(), debtId: d.id, day: addMonths(start, i), amount, paid: first, paidDay: first ? start : null, accId: null });
    });
  });
  sd.funds.forEach(([name, amount]) => S.funds.push({ id: nid(), name, amount }));
  sd.subs.forEach(([name, amount, date, period]) => S.subs.push({ id: nid(), name, amount, nextDay: dayOf(...date), period }));
  commit();
}

/* ====================== Dialog ====================== */
function modal({ title, body, buttons, onMount }) {
  const el = document.createElement('div');
  el.className = 'scrim';
  el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h2>${esc(title)}</h2><div class="sbody">${body || ''}</div><div class="sbtns"></div></div>`;
  const close = () => { el.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  el.addEventListener('mousedown', e => { if (e.target === el) close(); });
  const bar = $('.sbtns', el);
  (buttons || []).forEach(b => {
    const btn = document.createElement('button');
    btn.className = 'btn' + (b.kind === 'text' ? ' ghost' : b.kind === 'danger' ? ' danger' : '');
    btn.textContent = b.label;
    btn.addEventListener('click', () => { const r = b.fn ? b.fn(el) : undefined; if (r !== false) close(); });
    bar.appendChild(btn);
  });
  document.body.appendChild(el);
  if (onMount) onMount(el);
  const first = $('input:not([type=checkbox]):not([type=radio]), select', el);
  if (first && !first.dataset.noFocus && matchMedia('(hover:hover)').matches) first.focus();
  return { el, close };
}
const cancelBtn = { label: 'Hủy', kind: 'text' };
function confirmDlg(title, text, label, fn) {
  modal({ title, body: `<p style="margin:0">${esc(text)}</p>`, buttons: [cancelBtn, { label, kind: 'danger', fn }] });
}
const moneyField = (key, label, val) =>
  `<label class="fld"><span>${esc(label)}</span><input data-money data-k="${key}" inputmode="numeric" autocomplete="off" value="${val === '' || val == null ? '' : esc(val)}"><span class="hint">${val ? money(+val) : ''}</span></label>`;
const textField = (key, label, val, ph = '') =>
  `<label class="fld"><span>${esc(label)}</span><input data-k="${key}" autocomplete="off" placeholder="${esc(ph)}" value="${esc(val)}"></label>`;
const dateField = (key, label, day) =>
  `<label class="fld"><span>${esc(label)}</span><input type="date" data-k="${key}" value="${isoOf(day)}"></label>`;
const accOptions = (sel) => S.accounts.map(a => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
/* Gom giá trị các ô có data-k trong dialog. */
function values(el) {
  const v = {};
  el.querySelectorAll('[data-k]').forEach(i => {
    v[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.dataset.money !== undefined ? i.value.replace(/\D/g, '') : i.value;
  });
  return v;
}
document.addEventListener('input', e => {
  const t = e.target;
  if (t.matches && t.matches('[data-money]')) {
    const d = t.value.replace(/\D/g, '').slice(0, 12);
    if (t.value !== d) t.value = d;
    const h = t.parentElement.querySelector('.hint');
    if (h) h.textContent = d ? money(+d) : '';
  }
});

function accountDialog(a) {
  const isNew = !a;
  const cur = a || { name: '', balance: 0, include: true };
  modal({
    title: isNew ? 'Thêm tài khoản' : 'Sửa tài khoản',
    body: textField('name', 'Tên (MBS, tiền mặt...)', cur.name) + moneyField('bal', 'Số dư', isNew ? '' : String(Math.abs(cur.balance))) +
      `<label class="check"><input type="checkbox" data-k="neg" ${cur.balance < 0 ? 'checked' : ''}> Số dư âm</label>
       <label class="check"><input type="checkbox" data-k="inc" ${cur.include ? 'checked' : ''}> Tính vào tổng tiền</label>` +
      (isNew ? '' : `<button class="link danger" data-del style="align-self:flex-start">Xóa tài khoản</button>`),
    onMount: el => {
      const del = $('[data-del]', el);
      if (del) del.onclick = () => confirmDlg('Xóa tài khoản?', `Xóa "${cur.name}"? Các giao dịch cũ vẫn được giữ.`, 'Xóa', () => { deleteAccount(cur.id); el.remove(); });
    },
    buttons: [cancelBtn, {
      label: 'Lưu', fn: el => {
        const v = values(el);
        if (!v.name.trim()) { toast('Hãy nhập tên tài khoản'); return false; }
        saveAccount({ id: cur.id, name: v.name.trim(), balance: (+v.bal || 0) * (v.neg ? -1 : 1), include: v.inc });
      },
    }],
  });
}
function fundDialog(f) {
  const cur = f || { name: '', amount: 0 };
  modal({
    title: f ? 'Sửa tiền note' : 'Thêm tiền note',
    body: `<p class="muted" style="margin:0">Khoản này chỉ để ghi nhớ, không cộng vào tổng tiền.</p>` +
      textField('name', 'Tên / ghi chú', cur.name) + moneyField('amount', 'Số tiền', f ? String(cur.amount) : '') +
      (f ? `<button class="link danger" data-del style="align-self:flex-start">Xóa</button>` : ''),
    onMount: el => {
      const del = $('[data-del]', el);
      if (del) del.onclick = () => { S.funds = S.funds.filter(x => x.id !== cur.id); commit(); el.remove(); };
    },
    buttons: [cancelBtn, {
      label: 'Lưu', fn: el => {
        const v = values(el);
        if (!v.name.trim()) { toast('Hãy nhập tên'); return false; }
        saveFund({ id: cur.id, name: v.name.trim(), amount: +v.amount || 0 });
      },
    }],
  });
}
function payDialog(ids, title) {
  const list = S.ins.filter(i => ids.includes(i.id));
  const amount = sum(list, i => i.amount);
  // Mặc định chọn tài khoản đủ tiền; nếu không có thì tài khoản nhiều tiền nhất.
  const cand = S.accounts.filter(a => a.include).sort((a, b) => b.balance - a.balance);
  const first = cand.find(a => a.balance >= amount) || cand[0] || S.accounts[0];
  let sel = first ? first.id : null;
  modal({
    title,
    body: `<div><span class="lbl">Số tiền</span><b style="font-size:20px">${mm(amount)}</b></div>
      <div class="lbl">Trừ từ tài khoản:</div>
      <div id="opts">${S.accounts.map(a => `<label class="opt"><input type="radio" name="pay" value="${a.id}" ${a.id === sel ? 'checked' : ''}><span class="grow">${esc(a.name)}<br><span class="muted">Số dư ${mm(a.balance)}</span></span></label>`).join('')}
      <label class="opt"><input type="radio" name="pay" value="" ${sel == null ? 'checked' : ''}><span class="grow">Không trừ vào tài khoản nào</span></label></div>
      <div class="err" id="payerr"></div>`,
    onMount: el => {
      const upd = () => {
        const r = $('input[name=pay]:checked', el);
        const a = r && r.value ? acc(+r.value) : null;
        $('#payerr', el).textContent = a && a.balance < amount ? 'Số dư tài khoản này không đủ, sau khi trả sẽ bị âm.' : '';
      };
      el.addEventListener('change', upd); upd();
    },
    buttons: [cancelBtn, {
      label: 'Xác nhận đã trả', fn: el => {
        const r = $('input[name=pay]:checked', el);
        payIns(ids, r && r.value ? +r.value : null, today());
      },
    }],
  });
}
function insDialog(ins) {
  const title = `${debtName(ins.debtId)} • ${fmtDate(ins.day)}`;
  if (ins.paid) {
    const a = acc(ins.accId);
    modal({
      title,
      body: `<p style="margin:0">Đã trả ngày ${ins.paidDay ? fmtDate(ins.paidDay) : '?'}${a ? `, trừ từ ${esc(a.name)}` : ', không trừ tài khoản nào'}.</p><b>Số tiền: ${mm(ins.amount)}</b>`,
      buttons: [{ label: a ? 'Hoàn tác (hoàn lại tiền)' : 'Hoàn tác', kind: 'text', fn: () => undoPaid([ins.id]) }, { label: 'Đóng' }],
    });
    return;
  }
  modal({
    title,
    body: moneyField('amount', 'Số tiền kỳ này', String(ins.amount)) + `<button class="link danger" data-del style="align-self:flex-start">Xóa kỳ này</button>`,
    onMount: el => { $('[data-del]', el).onclick = () => { S.ins = S.ins.filter(i => i !== ins); commit(); el.remove(); }; },
    buttons: [cancelBtn, { label: 'Lưu', fn: el => { ins.amount = +values(el).amount || 0; commit(); } }],
  });
}
function debtDialog(d) {
  const isNew = !d;
  const now = parts(today());
  const defStart = addMonths(dayOf(now.y, now.m, 5), 1);
  modal({
    title: isNew ? 'Thêm khoản nợ' : 'Sửa khoản nợ',
    body: textField('name', 'Tên (TikTok PayLater, Mcredit...)', isNew ? '' : d.name) +
      `<div class="lbl" style="color:var(--ink)">${isNew ? 'Tự sinh lịch trả hằng tháng:' : 'Thêm các kỳ trả (để trống số kỳ nếu chỉ đổi tên):'}</div>` +
      dateField('start', 'Kỳ đầu', defStart) +
      `<label class="fld"><span>Số kỳ (tối đa 120)</span><input data-k="count" inputmode="numeric" value="${isNew ? 12 : ''}"></label>` +
      moneyField('amount', 'Số tiền mỗi kỳ', '') +
      `<p class="muted" style="margin:0">Mỗi lần thêm một đợt cùng số tiền. Nếu số tiền đổi theo giai đoạn, thêm đợt mới hoặc bấm vào từng ô trong bảng để sửa. Kỳ chưa trả trùng ngày sẽ được ghi đè số tiền.</p>` +
      (isNew ? '' : `<button class="link danger" data-del style="align-self:flex-start">Xóa khoản nợ này</button>`),
    onMount: el => {
      const del = $('[data-del]', el);
      if (del) del.onclick = () => confirmDlg(`Xóa khoản nợ "${d.name}"?`, 'Toàn bộ các kỳ trả của khoản này sẽ bị xóa. Lịch sử giao dịch đã ghi vẫn được giữ.', 'Xóa', () => { deleteDebt(d.id); el.remove(); });
    },
    buttons: [cancelBtn, {
      label: 'Lưu', fn: el => {
        const v = values(el);
        if (!v.name.trim()) { toast('Hãy nhập tên khoản nợ'); return false; }
        const start = fromIso(v.start) ?? defStart;
        saveDebt(d, v.name.trim(), start, parseInt(v.count, 10) || 0, +v.amount || 0);
      },
    }],
  });
}
const EXP_CATS = ['Ăn uống', 'Đi lại', 'Mua sắm', 'Hóa đơn', 'Giải trí', 'Sức khỏe', 'Học tập', 'Khác'];
const INC_CATS = ['Lương', 'Thưởng', 'Bán hàng', 'Được cho', 'Khác'];
function txnDialog(old) {
  if (!S.accounts.length) { toast('Hãy tạo ít nhất một tài khoản ở tab Tổng quan trước'); return; }
  const a0 = old && old.accId != null ? old.accId : S.accounts[0].id;
  const v = {
    type: old ? old.type : 'EXPENSE', amount: old ? String(old.amount) : '', acc: a0,
    to: old && old.toAccId != null ? old.toAccId : (S.accounts.find(a => a.id !== a0) || {}).id,
    cat: old ? old.cat : '', note: old ? old.note : '', day: isoOf(old ? old.day : today()),
  };
  const m = modal({
    title: old ? 'Sửa giao dịch' : 'Thêm giao dịch', body: '',
    buttons: [cancelBtn, {
      label: 'Lưu', fn: () => {
        const amount = +v.amount || 0;
        if (amount <= 0) { toast('Hãy nhập số tiền'); return false; }
        if (v.type === 'TRANSFER' && (v.to == null || +v.to === +v.acc)) { toast('Chọn hai tài khoản khác nhau'); return false; }
        saveTxn(old, {
          type: v.type, amount, accId: +v.acc, toAccId: v.type === 'TRANSFER' ? +v.to : null,
          cat: v.type === 'TRANSFER' ? 'Chuyển tiền' : v.cat, note: v.note.trim(), day: fromIso(v.day) ?? today(), insId: null,
        });
      },
    }],
  });
  const body = $('.sbody', m.el);
  const draw = () => {
    const cats = v.type === 'INCOME' ? INC_CATS : EXP_CATS;
    body.innerHTML = `
      <div class="chips">${[['EXPENSE', 'Chi'], ['INCOME', 'Thu'], ['TRANSFER', 'Chuyển']].map(([k, l]) => `<button class="chip ${v.type === k ? 'on' : ''}" data-type="${k}">${l}</button>`).join('')}</div>
      ${moneyField('amount', 'Số tiền', v.amount)}
      <label class="fld"><span>${v.type === 'TRANSFER' ? 'Từ tài khoản' : 'Tài khoản'}</span><select data-k="acc">${accOptions(+v.acc)}</select></label>
      ${v.type === 'TRANSFER'
        ? `<label class="fld"><span>Đến tài khoản</span><select data-k="to">${accOptions(+v.to)}</select></label>`
        : `<div class="lbl">Danh mục</div><div class="chips" style="flex-wrap:wrap">${cats.map(c => `<button class="chip ${v.cat === c ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>`}
      ${textField('note', 'Ghi chú', v.note)}
      ${dateField('day', 'Ngày', fromIso(v.day) ?? today())}
      ${old ? `<button class="link danger" data-del style="align-self:flex-start">Xóa giao dịch (hoàn lại số dư)</button>` : ''}`;
    const del = $('[data-del]', body);
    if (del) del.onclick = () => { deleteTxn(old); m.close(); };
  };
  body.addEventListener('input', e => {
    const t = e.target, k = t.dataset && t.dataset.k;
    if (k) v[k] = k === 'amount' ? t.value.replace(/\D/g, '') : t.value;
  });
  body.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.k; if (k) v[k] = e.target.value; });
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-type],[data-cat]'); if (!b) return;
    if (b.dataset.type) { v.type = b.dataset.type; v.cat = ''; }
    else v.cat = v.cat === b.dataset.cat ? '' : b.dataset.cat;
    draw();
  });
  draw();
}
function subDialog(s) {
  const cur = s || { name: '', amount: 0, nextDay: today() + 30, period: 12 };
  let period = cur.period;
  modal({
    title: s ? 'Sửa gia hạn' : 'Thêm gia hạn',
    body: textField('name', 'Tên phần mềm (CapCut...)', cur.name) + moneyField('amount', 'Số tiền mỗi kỳ', s ? String(cur.amount) : '') +
      `<div class="lbl">Chu kỳ gia hạn</div><div class="chips" id="per">${[1, 3, 6, 12].map(n => `<button class="chip ${n === period ? 'on' : ''}" data-p="${n}">${n} tháng</button>`).join('')}</div>` +
      dateField('day', 'Ngày gia hạn tới', cur.nextDay) +
      (s ? `<button class="link danger" data-del style="align-self:flex-start">Xóa</button>` : ''),
    onMount: el => {
      $('#per', el).onclick = e => {
        const b = e.target.closest('[data-p]'); if (!b) return;
        period = +b.dataset.p;
        el.querySelectorAll('#per .chip').forEach(c => c.classList.toggle('on', c === b));
      };
      const del = $('[data-del]', el);
      if (del) del.onclick = () => { S.subs = S.subs.filter(x => x.id !== cur.id); commit(); el.remove(); };
    },
    buttons: [cancelBtn, {
      label: 'Lưu', fn: el => {
        const v = values(el);
        if (!v.name.trim()) { toast('Hãy nhập tên'); return false; }
        saveSub({ id: cur.id, name: v.name.trim(), amount: +v.amount || 0, period, nextDay: fromIso(v.day) ?? cur.nextDay });
      },
    }],
  });
}

/* ====================== Màn hình ====================== */
const ui = { tab: 'dash', hidePaid: false, monthOffset: 0, simSel: new Set(), simPayoff: '' };
const statLine = (l, v, cls = '') => `<div class="stat"><span>${l}</span><b class="${cls}">${v}</b></div>`;

function viewDash() {
  const m = totalMoney(), rem = remaining(S.ins), nx = nextDue(S.ins), sf = shortfall(m, S.ins), fd = freeDay(S.ins);
  let h = `<h1 class="page-title">Tổng quan</h1>
  <section class="card hero"><div class="between"><span class="lbl">Tổng tiền</span><button class="link" data-act="toggleHide">${hide ? 'Hiện số dư' : 'Ẩn số dư'}</button></div>
    <div class="big">${mm(m)}</div>
    <div class="two"><div><span class="lbl">Nợ còn lại</span><b>${mm(rem)}</b></div>
    <div><span class="lbl">Tiền ròng (tiền − nợ)</span><b class="${m - rem < 0 ? 'neg' : ''}">${mm(m - rem)}</b></div></div></section>`;
  if (!S.accounts.length && !S.debts.length) {
    h += `<section class="card"><h3>Chưa có dữ liệu</h3><p class="muted" style="margin-top:0">Hãy thêm tài khoản và khoản nợ đầu tiên của bạn.</p>
      ${window.MYMONEY_SEED ? `<p class="muted">Hoặc nạp sẵn dữ liệu từ bảng tính cũ (4 tài khoản, 4 khoản nợ, CapCut, tiền note) rồi chỉnh số dư cho đúng.</p><button class="btn" data-act="seed">Nạp dữ liệu từ bảng cũ</button>` : ''}</section>`;
  }
  if (sf) h += `<section class="card warn"><b>⚠️ Có nguy cơ thiếu tiền</b><p style="margin:6px 0 0">Đến ngày ${fmtDate(sf.day)}, tổng nợ cộng dồn ${mm(sf.cum)} vượt tiền đang có ${mm(m)}, thiếu ${mm(sf.short)} (chưa tính thu nhập sắp tới).</p></section>`;
  if (nx) {
    const dn = Object.fromEntries(S.debts.map(d => [d.id, d.name]));
    h += `<section class="card"><div class="between"><div><span class="lbl">Kỳ trả tiếp theo</span><span class="${nx.day < today() ? 'neg' : ''}">${fmtDate(nx.day)} • ${dueLabel(nx.day)}</span></div><b style="font-size:20px">${mm(nx.total)}</b></div>
      <div style="margin:8px 0">${nx.items.map(i => statLine(esc(dn[i.debtId] || 'Nợ'), mm(i.amount))).join('')}</div>
      <button class="btn ghost sm" data-act="payNext" data-day="${nx.day}">Đánh dấu đã trả kỳ này</button></section>`;
  }
  if (fd != null) {
    const mo = monthsBetween(today(), fd);
    h += `<section class="card between"><div><span class="lbl">Dự kiến hết nợ</span><b>${fmtDate(fd)}</b></div><span>${mo <= 0 ? 'trong tháng này' : `còn khoảng ${mo} tháng`}</span></section>`;
  }
  h += `<div class="sec"><h2>Tài khoản</h2><button class="link" data-act="addAcc">+ Thêm</button></div><div class="list">` +
    S.accounts.map(a => `<button class="item" data-act="editAcc" data-id="${a.id}"><span class="grow">${esc(a.name)}${a.include ? '' : '<br><span class="muted">Không tính vào tổng</span>'}</span><span class="amt ${a.balance < 0 ? 'neg' : ''}">${mm(a.balance)}</span></button>`).join('') + `</div>`;
  h += `<div class="sec"><h2>Tiền note (không tính vào tổng)</h2><button class="link" data-act="addFund">+ Thêm</button></div><div class="list">` +
    S.funds.map(f => `<button class="item" data-act="editFund" data-id="${f.id}"><span class="grow">${esc(f.name)}</span><span class="amt">${mm(f.amount)}</span></button>`).join('') + `</div>`;
  return h;
}

function viewDebt() {
  const days = [...new Set(S.ins.map(i => i.day))].sort((a, b) => a - b);
  const nx = nextDue(S.ins), nextDay = nx ? nx.day : null, t0 = today();
  const rows = days.filter(d => !ui.hidePaid || S.ins.some(i => i.day === d && !i.paid && i.amount > 0));
  let h = `<div class="between"><h1 class="page-title" style="margin-bottom:4px">Lịch trả nợ</h1><button class="link" data-act="addDebt">+ Khoản nợ</button></div>`;
  if (!S.debts.length) return h + `<p class="muted">Chưa có khoản nợ nào. Bấm "+ Khoản nợ" để thêm, app sẽ tự sinh lịch trả hằng tháng.${window.MYMONEY_SEED ? ' Hoặc nạp dữ liệu từ bảng cũ ở tab Tổng quan.' : ''}</p>`;
  h += `<div class="chips" style="margin:6px 0 8px"><button class="chip ${ui.hidePaid ? 'on' : ''}" data-act="togglePaidRows">Ẩn kỳ đã trả</button></div>
  <p class="muted" style="margin:0 0 6px">Bấm tên cột để sửa/thêm kỳ • bấm số tiền để sửa • tick để đánh dấu đã trả</p>
  <div class="tablewrap"><table class="dt"><thead><tr><th class="d">Ngày trả</th>${S.debts.map(d => `<th data-act="editDebt" data-id="${d.id}" style="cursor:pointer">${esc(d.name)}</th>`).join('')}<th>Tổng nợ</th></tr></thead><tbody>`;
  for (const day of rows) {
    const ins = S.ins.filter(i => i.day === day);
    const pay = ins.filter(i => i.amount > 0), allPaid = pay.length > 0 && pay.every(i => i.paid);
    const over = day < t0 && pay.some(i => !i.paid);
    h += `<tr class="${day === nextDay ? 'next' : ''} ${over ? 'over' : ''}"><td class="d">${fmtDate(day)}</td>`;
    for (const d of S.debts) {
      const i = ins.find(x => x.debtId === d.id);
      h += i ? `<td class="c ${i.paid ? 'paid' : ''}"><div class="cell"><button class="a" data-act="editIns" data-id="${i.id}">${mm(i.amount)}</button>${i.amount > 0 ? `<input type="checkbox" data-act="togglePaid" data-id="${i.id}" ${i.paid ? 'checked' : ''} aria-label="Đã trả">` : ''}</div></td>` : `<td class="c"><div class="cell"><span class="muted">–</span></div></td>`;
    }
    h += `<td class="c tot ${allPaid ? 'paid' : ''}"><div class="cell"><span class="a" style="font-weight:650">${mm(sum(ins, i => i.amount))}</span>${pay.length ? `<input type="checkbox" data-act="toggleRow" data-day="${day}" ${allPaid ? 'checked' : ''} aria-label="Đã trả cả kỳ">` : ''}</div></td></tr>`;
  }
  return h + `</tbody></table></div>`;
}

function viewTxn() {
  const base = parts(today()), t = base.y * 12 + (base.m - 1) + ui.monthOffset;
  const y = Math.floor(t / 12), mo = t % 12 + 1, key = y * 100 + mo;
  const list = S.txns.filter(x => ymKey(x.day) === key);
  const inc = sum(list.filter(x => x.type === 'INCOME'), x => x.amount);
  const exp = sum(list.filter(x => x.type === 'EXPENSE'), x => x.amount);
  const dp = sum(list.filter(x => x.type === 'DEBT_PAY'), x => x.amount);
  const cats = new Map();
  list.filter(x => x.type === 'EXPENSE').forEach(x => cats.set(x.cat || 'Khác', (cats.get(x.cat || 'Khác') || 0) + x.amount));
  const catList = [...cats.entries()].sort((a, b) => b[1] - a[1]);
  let h = `<h1 class="page-title">Thu chi</h1>
  <div class="monthnav"><button data-act="mPrev" aria-label="Tháng trước">‹</button><b style="font-size:18px">Tháng ${mo}/${y}</b><button data-act="mNext" aria-label="Tháng sau">›</button></div>
  <section class="card">${statLine('Thu', '+' + mm(inc), 'pos')}${statLine('Chi', '-' + mm(exp))}${statLine('Trả nợ', '-' + mm(dp))}${statLine('Chênh lệch', mm(inc - exp - dp), inc - exp - dp < 0 ? 'neg' : '')}</section>`;
  if (catList.length) {
    const top = catList[0][1] || 1;
    h += `<section class="card"><h3>Chi theo danh mục</h3>${catList.map(([c, v]) => `<div style="margin-bottom:8px"><div class="between"><span>${esc(c)}</span><span>${mm(v)}</span></div><div class="bar"><i style="width:${Math.round(v / top * 100)}%"></i></div></div>`).join('')}</section>`;
  }
  if (!list.length) h += `<p class="muted">Chưa có giao dịch trong tháng này. Bấm + để ghi thu/chi.</p>`;
  const days = [...new Set(list.map(x => x.day))].sort((a, b) => b - a);
  for (const day of days) {
    h += `<div class="daylbl">${fmtDate(day)}</div><div class="list">`;
    list.filter(x => x.day === day).sort((a, b) => b.created - a.created).forEach(x => {
      const from = acc(x.accId) ? acc(x.accId).name : '(đã xóa)', to = acc(x.toAccId) ? acc(x.toAccId).name : '(đã xóa)';
      const title = x.type === 'TRANSFER' ? `Chuyển ${from} → ${to}` : (x.cat || 'Khác');
      const sub = [x.type === 'TRANSFER' ? '' : from, x.note].filter(Boolean).join(' • ');
      const sign = x.type === 'INCOME' ? '+' : x.type === 'TRANSFER' ? '' : '-';
      h += `<button class="item" data-act="editTxn" data-id="${x.id}"><span class="grow">${esc(title)}${sub ? `<br><span class="muted">${esc(sub)}</span>` : ''}</span><span class="amt ${x.type === 'INCOME' ? 'pos' : x.type === 'TRANSFER' ? '' : 'neg'}">${sign}${mm(x.amount)}</span></button>`;
    });
    h += `</div>`;
  }
  return h + `<button class="fab" data-act="addTxn" aria-label="Thêm giao dịch">+</button>`;
}

const barChart = (data, alt) => {
  const max = Math.max(1, ...data.map(d => d[1]));
  return `<div class="chart ${alt ? 'alt' : ''}">${data.map(([k, v]) => `<div class="col"><span>${short(v)}</span><i style="height:${Math.max(2, Math.round(110 * v / max))}px"></i><span>${fmtYM(k)}</span></div>`).join('')}</div>`;
};

function viewForecast() {
  const m = totalMoney(), ms = monthly(S.ins), la = leftAfter(S.ins), bd = byDebt(S.ins), tr = remaining(S.ins);
  let h = `<h1 class="page-title">Dự báo & phân tích nợ</h1>`;
  if (!ms.length) return h + `<p class="muted">Chưa có kỳ nợ nào chưa trả để dự báo.</p>`;
  const pk = ms.reduce((a, b) => (b[1] > a[1] ? b : a));
  h += `<section class="card"><h3>Phải trả mỗi tháng</h3>${barChart(ms)}<p class="muted" style="margin:6px 0 0">Tháng căng nhất: ${fmtYM(pk[0])} (${mm(pk[1])})</p></section>
  <section class="card"><h3>Nợ còn lại sau mỗi tháng</h3>${barChart(la, true)}</section>
  <section class="card"><h3>Nợ còn lại theo khoản</h3>${[...bd.entries()].sort((a, b) => b[1].sum - a[1].sum).map(([id, e]) => `<div style="margin-bottom:10px"><div class="between"><span>${esc(debtName(id))}</span><span>${e.n} kỳ • ${mm(e.sum)}</span></div><div class="bar"><i style="width:${Math.round(e.sum / Math.max(1, tr) * 100)}%"></i></div></div>`).join('')}</section>`;
  let cum = 0;
  h += `<section class="card"><h3>Dòng tiền nếu không có thu nhập mới</h3><p class="muted" style="margin-top:0">Tiền hiện có ${mm(m)}. Cột cuối là số tiền còn lại sau khi trả hết tháng đó.</p>
  <table class="ft"><thead><tr><th>Tháng</th><th>Phải trả</th><th>Còn lại</th></tr></thead><tbody>${ms.map(([k, due]) => { cum += due; const left = m - cum; return `<tr><td>${fmtYM(k)}</td><td>${mm(due)}</td><td class="${left < 0 ? 'neg' : ''}" style="${left < 0 ? 'font-weight:700' : ''}">${mm(left)}</td></tr>`; }).join('')}</tbody></table></section>`;
  const cands = S.debts.filter(d => bd.has(d.id));
  h += `<section class="card"><h3>Mô phỏng tất toán sớm</h3><p class="muted" style="margin-top:0">Chọn khoản muốn tất toán ngay để xem tiền còn lại và tháng nào nhẹ đi. Chưa có dữ liệu lãi/phí nên mặc định số tiền tất toán = tổng các kỳ còn lại.</p>
  ${cands.map(d => `<label class="opt"><input type="checkbox" data-act="simToggle" data-id="${d.id}" ${ui.simSel.has(d.id) ? 'checked' : ''}><span class="grow">${esc(d.name)}<br><span class="muted">còn ${bd.get(d.id).n} kỳ</span></span><span>${mm(bd.get(d.id).sum)}</span></label>`).join('')}
  <div id="simBox"></div>
  ${cands.length > 1 ? `<div class="lbl" style="margin-top:12px;color:var(--ink);font-weight:650">Gợi ý thứ tự trả (nợ còn lại nhỏ nhất trước)</div>${[...cands].sort((a, b) => bd.get(a.id).sum - bd.get(b.id).sum).map((d, i) => `<div class="muted">${i + 1}. ${esc(d.name)} — ${mm(bd.get(d.id).sum)}</div>`).join('')}<div class="muted">Chỉ mang tính tham khảo: nếu khoản nào có lãi/phí cao thì nên cân nhắc trả trước.</div>` : ''}</section>`;
  return h;
}
function renderSim() {
  const box = $('#simBox'); if (!box) return;
  ui.simSel = new Set([...ui.simSel].filter(id => byDebt(S.ins).has(id)));
  if (!ui.simSel.size) { box.innerHTML = ''; return; }
  const m = totalMoney();
  const r = simulate(m, S.ins, ui.simSel, ui.simPayoff === '' ? null : +ui.simPayoff);
  const ok = r.can && !r.sf;
  box.innerHTML = `<label class="fld" style="margin-top:10px"><span>Số tiền tất toán thực tế (để trống nếu bằng tổng còn lại)</span><input data-money inputmode="numeric" id="simPayoff" value="${esc(ui.simPayoff)}"><span class="hint">${ui.simPayoff ? money(+ui.simPayoff) : ''}</span></label>
  <div class="res">${statLine('Tổng các kỳ còn lại', mm(r.rs))}${statLine('Cần trả ngay', mm(r.payoff))}
  ${r.saved !== 0 ? statLine(r.saved > 0 ? 'Tiết kiệm được' : 'Phát sinh thêm', mm(Math.abs(r.saved))) : ''}
  ${statLine('Tiền còn lại sau khi trả', mm(r.after), r.after < 0 ? 'neg' : '')}${statLine('Tháng nặng nhất', `${mm(r.peakB)} → ${mm(r.peakA)}`)}
  ${statLine('Ngày hết nợ', `${r.freeB ? fmtDate(r.freeB) : '—'} → ${r.freeA ? fmtDate(r.freeA) : 'hết nợ'}`)}
  <p style="margin:8px 0 0;font-weight:650" class="${ok ? '' : 'neg'}">${!r.can ? `Chưa đủ tiền để tất toán ngay (thiếu ${mm(-r.after)}).` : r.sf ? `Đủ tiền tất toán, nhưng đến ${fmtDate(r.sf.day)} các khoản còn lại sẽ thiếu ${mm(r.sf.short)} nếu chưa có thu nhập mới.` : 'Đủ tiền để tất toán và vẫn đủ trả các khoản còn lại.'}</p></div>`;
}

function viewMore() {
  const pm = sum(S.subs, s => Math.floor(s.amount / Math.max(1, s.period))), py = sum(S.subs, s => Math.floor(s.amount * 12 / Math.max(1, s.period)));
  let h = `<h1 class="page-title">Khác</h1><div class="sec" style="margin-top:0"><h2>Gia hạn phần mềm sử dụng</h2><button class="link" data-act="addSub">+ Thêm</button></div>`;
  if (S.subs.length) h += `<section class="card">${statLine('Chi phí quy ra mỗi tháng', mm(pm))}${statLine('Chi phí mỗi năm', mm(py))}</section>`;
  h += `<div class="list">` + S.subs.slice().sort((a, b) => a.nextDay - b.nextDay).map(s => {
    const near = s.nextDay - today() <= 30;
    return `<div class="item" style="flex-direction:column;align-items:stretch"><button class="item" style="border:0;padding:0" data-act="editSub" data-id="${s.id}"><span class="grow"><b>${esc(s.name)}</b><br><span class="${near ? 'neg' : 'muted'}">Gia hạn ${fmtDate(s.nextDay)} • ${dueLabel(s.nextDay)} • mỗi ${s.period} tháng</span></span><span class="amt">${mm(s.amount)}</span></button>${near ? `<button class="link" style="align-self:flex-start" data-act="renewSub" data-id="${s.id}">Đã gia hạn, dời sang kỳ sau</button>` : ''}</div>`;
  }).join('') + `</div>` + (S.subs.length ? '' : `<p class="muted">Chưa có mục nào.</p>`);
  h += `<div class="sec"><h2>Bảo mật</h2></div><section class="card">
    <label class="switch"><span class="grow">Ẩn số dư<br><span class="muted">Hiện •••••• thay cho số tiền trong toàn app</span></span><input type="checkbox" data-act="toggleHide" ${hide ? 'checked' : ''}></label>
    <p style="margin:10px 0 6px">${ST.pinHash ? 'Mã PIN: đang bật. App tự khóa mỗi khi bạn thoát ra.' : 'Mã PIN: chưa bật.'}</p>
    ${ST.pinHash ? `<div class="row"><button class="btn ghost sm" data-act="pin" data-mode="change">Đổi PIN</button><button class="btn ghost sm" data-act="pin" data-mode="disable">Tắt PIN</button></div>` : `<button class="btn sm" data-act="pin" data-mode="setup">Đặt mã PIN</button>`}
    <p class="muted" style="margin-bottom:0">PIN chỉ khóa màn hình app, không mã hóa dữ liệu. Dữ liệu nằm trong trình duyệt trên điện thoại bạn, không gửi đi đâu. Nếu quên PIN, cách duy nhất là xóa dữ liệu trang web trong cài đặt trình duyệt (mất hết dữ liệu).</p></section>
  <div class="sec"><h2>Dữ liệu</h2></div><section class="card">
    ${window.MYMONEY_SEED ? `<button class="btn ghost sm" data-act="seed">Nạp dữ liệu từ bảng cũ</button><br><br>` : ''}
    <button class="link danger" data-act="wipe">Xóa toàn bộ dữ liệu</button>
    <p class="muted" style="margin-bottom:0">Dữ liệu chỉ nằm trên thiết bị này. Xóa dữ liệu duyệt web, gỡ app hoặc đổi điện thoại sẽ làm mất dữ liệu.</p></section>`;
  return h;
}

const VIEWS = { dash: viewDash, debt: viewDebt, txn: viewTxn, fc: viewForecast, more: viewMore };
function render() {
  const view = $('#view');
  const keepScroll = view.dataset.tab === ui.tab ? window.scrollY : 0;
  view.dataset.tab = ui.tab;
  view.innerHTML = VIEWS[ui.tab]();
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === ui.tab));
  if (ui.tab === 'fc') renderSim();
  window.scrollTo(0, keepScroll);
}

/* ====================== Sự kiện ====================== */
document.addEventListener('click', e => {
  const nav = e.target.closest('#nav [data-tab]');
  if (nav) { ui.tab = nav.dataset.tab; render(); window.scrollTo(0, 0); return; }
  const el = e.target.closest('[data-act]'); if (!el || !$('#app').contains(el)) return;
  const id = el.dataset.id ? +el.dataset.id : null;
  const act = el.dataset.act;
  if (act === 'togglePaid' || act === 'toggleRow') e.preventDefault(); // render lại sẽ đặt trạng thái đúng
  switch (act) {
    case 'toggleHide': hide = !hide; ST.hide = hide; saveSettings(); render(); break;
    case 'seed': confirmDlg('Nạp dữ liệu từ bảng cũ?', 'Dữ liệu sẽ được THÊM vào dữ liệu hiện có. Nếu đã nạp rồi, bạn sẽ có bản trùng lặp.', 'Nạp dữ liệu', seedFromSheet); break;
    case 'wipe': confirmDlg('Xóa toàn bộ dữ liệu?', 'Tất cả tài khoản, khoản nợ, giao dịch, gia hạn và tiền note sẽ bị xóa vĩnh viễn, không thể khôi phục.', 'Xóa hết', () => { S = empty(); commit(); }); break;
    case 'addAcc': accountDialog(null); break;
    case 'editAcc': accountDialog(acc(id)); break;
    case 'addFund': fundDialog(null); break;
    case 'editFund': fundDialog(S.funds.find(f => f.id === id)); break;
    case 'payNext': payDialog(S.ins.filter(i => !i.paid && i.amount > 0 && i.day === +el.dataset.day).map(i => i.id), `Đã trả kỳ ${fmtDate(+el.dataset.day)}`); break;
    case 'addDebt': debtDialog(null); break;
    case 'editDebt': debtDialog(S.debts.find(d => d.id === id)); break;
    case 'editIns': insDialog(S.ins.find(i => i.id === id)); break;
    case 'togglePaid': { const i = S.ins.find(x => x.id === id); if (i.paid) undoPaid([id]); else payDialog([id], 'Đánh dấu đã trả'); break; }
    case 'toggleRow': {
      const day = +el.dataset.day, pay = S.ins.filter(i => i.day === day && i.amount > 0);
      if (pay.every(i => i.paid)) undoPaid(pay.map(i => i.id)); else payDialog(pay.filter(i => !i.paid).map(i => i.id), 'Đánh dấu đã trả');
      break;
    }
    case 'togglePaidRows': ui.hidePaid = !ui.hidePaid; render(); break;
    case 'addTxn': txnDialog(null); break;
    case 'editTxn': {
      const t = S.txns.find(x => x.id === id);
      if (t.type === 'DEBT_PAY') modal({ title: 'Giao dịch trả nợ', body: `<p style="margin:0">${esc(t.note)}<br>Số tiền ${mm(t.amount)}.</p><p class="muted" style="margin:0">Muốn hủy khoản trả này, vào tab Lịch nợ và bỏ tick ô tương ứng, tiền sẽ được hoàn lại tài khoản.</p>`, buttons: [{ label: 'Đóng' }] });
      else txnDialog(t);
      break;
    }
    case 'mPrev': ui.monthOffset--; render(); break;
    case 'mNext': ui.monthOffset++; render(); break;
    case 'simToggle': if (el.checked) ui.simSel.add(id); else ui.simSel.delete(id); renderSim(); break;
    case 'addSub': subDialog(null); break;
    case 'editSub': subDialog(S.subs.find(s => s.id === id)); break;
    case 'renewSub': { const s = S.subs.find(x => x.id === id); s.nextDay = addMonths(s.nextDay, s.period); commit(); break; }
    case 'pin': pinFlow(el.dataset.mode); break;
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'simPayoff') { ui.simPayoff = e.target.value.replace(/\D/g, '').slice(0, 12); renderSim2(); }
});
function renderSim2() { // cập nhật kết quả mà không mất con trỏ ô nhập
  const inp = $('#simPayoff'); const keep = inp ? inp.selectionStart : 0;
  renderSim();
  const n = $('#simPayoff'); if (n) { n.focus(); try { n.setSelectionRange(keep, keep); } catch (_) { /* bỏ qua */ } }
}

/* ====================== PIN ====================== */
const b64e = u => btoa(String.fromCharCode(...u));
const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function hashPin(pin, saltB64) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: b64d(saltB64), iterations: 150000, hash: 'SHA-256' }, key, 256);
  return b64e(new Uint8Array(bits));
}
async function setPin(pin) {
  const salt = b64e(crypto.getRandomValues(new Uint8Array(16)));
  ST.pinSalt = salt; ST.pinHash = await hashPin(pin, salt); ST.fails = 0; ST.lockUntil = 0; saveSettings();
}
async function checkPin(pin) { return !ST.pinHash || (await hashPin(pin, ST.pinSalt)) === ST.pinHash; }

/* Bàn phím nhập PIN dùng chung cho màn khóa và hộp thoại đặt PIN. */
function pinPad(root, { title, onSubmit, onCancel, getError }) {
  let pin = '';
  const draw = () => {
    const err = getError ? getError() : '';
    root.innerHTML = `<h1>${esc(title)}</h1><div class="dots" aria-label="${pin.length} số đã nhập">${pin ? '● '.repeat(pin.length).trim() : '· · · ·'}</div><div class="err" style="min-height:20px">${esc(err || '')}</div>
    <div class="pad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK'].map(k => `<button data-k="${k}" ${err && /giây/.test(err) ? 'disabled' : ''}>${k}</button>`).join('')}</div>
    ${onCancel ? `<button class="link" data-cancel style="margin-top:8px">Hủy</button>` : ''}`;
  };
  const press = k => {
    if (k === '⌫') pin = pin.slice(0, -1);
    else if (k === 'OK') { if (pin.length >= 4) { const p = pin; pin = ''; draw(); onSubmit(p); return; } }
    else if (pin.length < 8) pin += k;
    draw();
  };
  root.onclick = e => {
    const b = e.target.closest('[data-k]'); if (b) return press(b.dataset.k);
    if (e.target.closest('[data-cancel]') && onCancel) onCancel();
  };
  root.redraw = draw; root.press = press;
  draw();
}
const lockEl = $('#lock');
let lockTimer = 0;
function showLock() {
  $('#app').hidden = true; lockEl.hidden = false;
  const tick = () => {
    const left = Math.ceil((ST.lockUntil - Date.now()) / 1000);
    if (left > 0) { lockEl.redraw(); clearTimeout(lockTimer); lockTimer = setTimeout(tick, 500); } else lockEl.redraw();
  };
  pinPad(lockEl, {
    title: 'Nhập mã PIN',
    getError: () => {
      const left = Math.ceil((ST.lockUntil - Date.now()) / 1000);
      return left > 0 ? `Sai nhiều lần, thử lại sau ${left} giây` : ST.fails > 0 ? 'Sai mã PIN' : '';
    },
    onSubmit: async pin => {
      if (Date.now() < ST.lockUntil) return;
      if (await checkPin(pin)) { ST.fails = 0; saveSettings(); unlock(); }
      else {
        ST.fails++;
        if (ST.fails % 5 === 0) ST.lockUntil = Date.now() + 30000 * (ST.fails / 5);
        saveSettings(); tick(); lockEl.redraw();
      }
    },
  });
  tick();
}
function unlock() { lockEl.hidden = true; $('#app').hidden = false; render(); }
document.addEventListener('keydown', e => {
  if (lockEl.hidden && !lockEl.dataset.flow) return;
  if (/^\d$/.test(e.key) || e.key === 'Backspace' || e.key === 'Enter') {
    lockEl.press && lockEl.press(e.key === 'Backspace' ? '⌫' : e.key === 'Enter' ? 'OK' : e.key);
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && ST.pinHash && lockEl.hidden) { document.querySelectorAll('.scrim').forEach(s => s.remove()); showLock(); }
});
function pinFlow(mode) {
  if (!(window.crypto && crypto.subtle)) { toast('Trình duyệt này không hỗ trợ đặt PIN (cần kết nối https)'); return; }
  let step = mode === 'setup' ? 1 : 0, first = '', error = '';
  const wrap = document.createElement('div');
  wrap.className = 'scrim'; wrap.style.alignItems = 'stretch';
  const sheet = document.createElement('div');
  sheet.style.cssText = 'background:var(--bg);width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:24px';
  wrap.appendChild(sheet); document.body.appendChild(wrap);
  const close = () => { wrap.remove(); };
  const titles = ['Nhập mã PIN hiện tại', 'Nhập mã PIN mới (4-8 số)', 'Nhập lại mã PIN mới'];
  const start = () => pinPad(sheet, {
    title: titles[step], onCancel: close, getError: () => error,
    onSubmit: async pin => {
      if (step === 0) {
        if (await checkPin(pin)) { error = ''; if (mode === 'disable') { ST.pinHash = null; ST.pinSalt = null; ST.fails = 0; saveSettings(); close(); render(); toast('Đã tắt PIN'); return; } step = 1; } else error = 'Sai mã PIN';
      } else if (step === 1) { first = pin; error = ''; step = 2; }
      else if (pin === first) { await setPin(pin); close(); render(); toast('Đã đặt mã PIN'); return; }
      else { error = 'Mã nhập lại không khớp, thử lại'; step = 1; }
      start();
    },
  });
  start();
}

/* ====================== Khởi động ====================== */
if (location.protocol.startsWith('http') && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* chạy được cả khi không có SW */ });
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if (ST.pinHash) showLock(); else unlock();
if (location.search.includes('debug')) window.__app = { get S() { return S; }, ui, render }; // chỉ để kiểm thử
})();
