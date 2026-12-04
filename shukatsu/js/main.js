// 入口：状态、事件绑定、对话框
import * as store from './store.js';
import * as notify from './notify.js';
import { STAGES, EVENT_TYPES, INDUSTRY_PRESETS, PRIORITIES } from './constants.js';
import { $, $$, esc, todayStr, parseYmd, ymd, fmtMD, weekdayJa, debounce, copyText, download, stamp, pad, countdown } from './utils.js';
import { kpis, eventStatus } from './derive.js';
import { renderKpis, renderCalendar, renderDayPanel, renderAgenda, parseQuickAdd } from './views.js';
import { renderStageChips, renderTable, renderBoard, industriesOf } from './companies.js';
import { renderStats } from './stats.js';
import { exportXlsx } from './io.js';
import { buildSample } from './sample.js';

/* ---------------- UI 状态（持久化偏好） ---------------- */
const UI_KEY = 'shukatsu.v1.ui';
const saved = (() => { try { return JSON.parse(localStorage.getItem(UI_KEY)) || {}; } catch { return {}; } })();
const now = new Date();
const ui = {
  viewY: now.getFullYear(),
  viewM: now.getMonth(),
  selected: todayStr(),
  range: [7, 14, 30].includes(saved.range) ? saved.range : 14,
  showDone: !!saved.showDone,
  view: saved.view === 'board' ? 'board' : 'list',
  sort: saved.sort || { key: 'next', dir: 1 },
  filter: { stage: 'all', industry: 'all', q: '' },
  statsOpen: !!saved.statsOpen,
};
const saveUi = () => localStorage.setItem(UI_KEY, JSON.stringify({
  range: ui.range, showDone: ui.showDone, view: ui.view, sort: ui.sort, statsOpen: ui.statsOpen,
}));

/* ---------------- 渲染 ---------------- */
function renderAll() {
  const data = store.getData();
  const year = store.getYear();
  $('#yearTitle').textContent = year;
  document.title = `就活工作台 ${year} · 投递进度与日程`;
  const t = todayStr();
  $('#todayLabel').textContent = `今天 ${t.replace(/-/g, '/')} (${weekdayJa(t)})`;

  renderYears();
  renderKpis($('#kpis'), kpis(data));
  renderCalendarArea();
  renderAgenda($('#agenda'), { data, range: ui.range, showDone: ui.showDone });
  $$('.agenda-panel [data-range]').forEach((b) => b.classList.toggle('is-on', Number(b.dataset.range) === ui.range));
  $('#showDone').checked = ui.showDone;
  renderCompanies();
  if (ui.statsOpen) renderStats($('#statsSummary'), $('#statsTable'), data.companies);
  else renderStatsSummaryOnly();
  const ls = store.getLastSaved();
  $('#savedAt').innerHTML = ls ? `已自动保存 <span class="mono">${pad(ls.getHours())}:${pad(ls.getMinutes())}</span> · 仅存于本浏览器` : '数据仅保存在本浏览器，记得定期备份';
}

function renderStatsSummaryOnly() {
  // 折叠状态下也展示摘要数字，但不初始化图表
  renderStats($('#statsSummary'), $('#statsTable'), store.getData().companies, { charts: false });
}

function renderCalendarArea() {
  const data = store.getData();
  $('#monthLabel').textContent = `${ui.viewY}年 ${pad(ui.viewM + 1)}月`;
  renderCalendar($('#calendar'), { viewY: ui.viewY, viewM: ui.viewM, selected: ui.selected, data });
  renderDayPanel($('#dayPanel'), { selected: ui.selected, data });
}

function renderCompanies() {
  const data = store.getData();
  // 行业下拉
  const inds = industriesOf(data);
  if (ui.filter.industry !== 'all' && !inds.includes(ui.filter.industry)) ui.filter.industry = 'all';
  $('#industryFilter').innerHTML = `<option value="all">全部行业</option>${inds.map((i) => `<option ${i === ui.filter.industry ? 'selected' : ''}>${esc(i)}</option>`).join('')}`;
  renderStageChips($('#stageChips'), data, ui.filter);
  $$('.companies [data-view]').forEach((b) => b.classList.toggle('is-on', b.dataset.view === ui.view));
  if (ui.view === 'board') renderBoard($('#companyView'), data, ui.filter);
  else renderTable($('#companyView'), data, ui.filter, ui.sort);
}

function renderYears() {
  const cur = store.getYear();
  $('#yearList').innerHTML = store.getYears().slice().reverse().map((y) => {
    const s = store.yearSummary(y);
    return `<li><button type="button" class="${y === cur ? 'is-on' : ''}" data-year="${y}">
      <span class="mono">${y}</span><small class="mono">${s.companies} 社</small></button></li>`;
  }).join('');
}

/* ---------------- Toast ---------------- */
function toast(msg, { undo, tone = '' } = {}) {
  const el = document.createElement('div');
  el.className = `toast ${tone}`;
  el.innerHTML = `<span>${msg}</span>${undo ? '<button type="button">撤销</button>' : ''}`;
  $('#toasts').appendChild(el);
  // 最多同时显示 3 条
  while ($('#toasts').children.length > 3) $('#toasts').firstElementChild.remove();
  const close = () => { el.classList.add('is-out'); setTimeout(() => el.remove(), 200); };
  if (undo) el.querySelector('button').onclick = () => { store.undo(); close(); toast('已撤销'); };
  setTimeout(close, undo ? 6000 : 2600);
}

/* ---------------- 日历交互 ---------------- */
function selectDate(ds, { jump = true } = {}) {
  ui.selected = ds;
  if (jump) {
    const d = parseYmd(ds);
    ui.viewY = d.getFullYear();
    ui.viewM = d.getMonth();
  }
  renderCalendarArea();
}

function shiftMonth(n) {
  const d = new Date(ui.viewY, ui.viewM + n, 1);
  ui.viewY = d.getFullYear();
  ui.viewM = d.getMonth();
  renderCalendarArea();
}

$('#prevMonth').onclick = () => shiftMonth(-1);
$('#nextMonth').onclick = () => shiftMonth(1);
$('#todayBtn').onclick = () => selectDate(todayStr());

$('#calendar').addEventListener('click', (ev) => {
  const cell = ev.target.closest('[data-date]');
  if (cell) selectDate(cell.dataset.date, { jump: cell.classList.contains('is-out') });
});
$('#calendar').addEventListener('dblclick', (ev) => {
  const cell = ev.target.closest('[data-date]');
  if (cell) openEventDialog({ date: cell.dataset.date });
});
// 日历格子键盘导航（方向键在格子间移动）
$('#calendar').addEventListener('keydown', (ev) => {
  const cell = ev.target.closest('[data-date]');
  if (!cell) return;
  const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[ev.key];
  if (!delta) return;
  ev.preventDefault();
  ev.stopPropagation();
  const d = parseYmd(cell.dataset.date);
  d.setDate(d.getDate() + delta);
  selectDate(ymd(d));
  $(`#calendar [data-date="${ymd(d)}"]`)?.focus();
});

/* ---------------- 当日面板 ---------------- */
$('#dayPanel').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const form = ev.target;
  const text = form.text.value.trim();
  if (!text) { openEventDialog({ date: ui.selected }); return; }
  const parsed = parseQuickAdd(text, store.getData().companies, form.type.value);
  store.upsertEvent({ ...parsed, date: ui.selected, done: false, location: '', note: '' });
  const cname = store.getData().companies.find((c) => c.id === parsed.companyId)?.name;
  toast(`已添加：${fmtMD(ui.selected)} ${parsed.time || '全天'} · ${EVENT_TYPES[parsed.type].short}${cname ? ' · ' + esc(cname) : ''}`, { undo: true });
  setTimeout(() => $('#quickAdd input[name=text]')?.focus(), 0);
});
$('#dayPanel').addEventListener('click', (ev) => {
  const act = ev.target.closest('[data-act]')?.dataset.act;
  if (act === 'new-event-full') {
    const text = $('#quickAdd input[name=text]').value.trim();
    const pre = text ? parseQuickAdd(text, store.getData().companies, $('#quickAdd select').value) : {};
    openEventDialog({ ...pre, date: ui.selected });
  }
});
$('#dayPanel').addEventListener('change', onToggle);
$('#dayPanel').addEventListener('click', onEditEvent);

/* ---------------- 待办清单 ---------------- */
function onToggle(ev) {
  if (ev.target.dataset.act !== 'toggle') return;
  const id = ev.target.closest('[data-id]').dataset.id;
  const done = ev.target.checked;
  const e = store.getData().events.find((x) => x.id === id);
  const item = ev.target.closest('li');
  const apply = () => {
    store.toggleEvent(id, done);
    toast(done ? `已完成：${esc(e?.title || '')}` : '已标记为未完成', { undo: true, tone: done ? 'ok' : '' });
  };
  // 勾选时先播放划掉动画再移动位置，避免列表瞬间跳动
  if (done && item) { item.classList.add('is-completing'); setTimeout(apply, 260); } else apply();
}
function onEditEvent(ev) {
  if (ev.target.closest('a,[data-stop]')) return;
  const el = ev.target.closest('[data-act="edit-event"]');
  if (!el) return;
  const id = el.closest('[data-id]').dataset.id;
  openEventDialog(store.getData().events.find((x) => x.id === id));
}
$('#agenda').addEventListener('change', onToggle);
$('#agenda').addEventListener('click', (ev) => {
  if (ev.target.closest('[data-act="load-sample"]')) return loadSample();
  onEditEvent(ev);
});
// 悬停待办 → 日历中高亮对应日期
$('#agenda').addEventListener('mouseover', (ev) => {
  const li = ev.target.closest('.ag-item');
  $$('#calendar .is-hint').forEach((x) => x.classList.remove('is-hint'));
  if (li) $(`#calendar [data-date="${li.dataset.date}"]`)?.classList.add('is-hint');
});
$('#agenda').addEventListener('mouseleave', () => $$('#calendar .is-hint').forEach((x) => x.classList.remove('is-hint')));
$('.agenda-panel .seg').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-range]');
  if (!b) return;
  ui.range = Number(b.dataset.range);
  saveUi();
  renderAll();
});
$('#showDone').onchange = (ev) => { ui.showDone = ev.target.checked; saveUi(); renderAll(); };

/* ---------------- 企业表 ---------------- */
$('#searchInput').addEventListener('input', debounce((ev) => { ui.filter.q = ev.target.value; renderCompanies(); }, 120));
$('#industryFilter').onchange = (ev) => { ui.filter.industry = ev.target.value; renderCompanies(); };
$('#stageChips').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-stage]');
  if (!b) return;
  ui.filter.stage = ui.filter.stage === b.dataset.stage ? 'all' : b.dataset.stage;
  renderCompanies();
});
$('.companies .seg').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-view]');
  if (!b) return;
  ui.view = b.dataset.view;
  saveUi();
  renderCompanies();
});

const companyView = $('#companyView');
companyView.addEventListener('click', async (ev) => {
  const sortBtn = ev.target.closest('[data-sort]');
  if (sortBtn) {
    const k = sortBtn.dataset.sort;
    ui.sort = ui.sort.key === k ? { key: k, dir: -ui.sort.dir } : { key: k, dir: 1 };
    saveUi();
    return renderCompanies();
  }
  const copyBtn = ev.target.closest('[data-copy]');
  if (copyBtn) {
    const ok = await copyText(copyBtn.dataset.copy);
    copyBtn.classList.add('is-copied');
    setTimeout(() => copyBtn.classList.remove('is-copied'), 900);
    return toast(ok ? '已复制到剪贴板' : '复制失败，请手动选择');
  }
  const act = ev.target.closest('[data-act]')?.dataset.act;
  const id = ev.target.closest('[data-id]')?.dataset.id;
  if (act === 'edit-company') openCompanyDialog(findCompany(id));
  else if (act === 'add-event-for') openEventDialog({ companyId: id, date: ui.selected });
  else if (act === 'clear-filter') { ui.filter = { stage: 'all', industry: 'all', q: '' }; $('#searchInput').value = ''; renderCompanies(); }
  else if (act === 'load-sample') loadSample();
});
companyView.addEventListener('dblclick', (ev) => {
  if (ev.target.closest('a,button,select')) return;
  const id = ev.target.closest('tr[data-id], .card[data-id]')?.dataset.id;
  if (id) openCompanyDialog(findCompany(id));
});
companyView.addEventListener('keydown', (ev) => {
  const card = ev.target.closest('.card[data-id]');
  if (card && ev.key === 'Enter') openCompanyDialog(findCompany(card.dataset.id));
});
companyView.addEventListener('change', (ev) => {
  if (ev.target.dataset.act !== 'stage') return;
  const id = ev.target.closest('[data-id]').dataset.id;
  changeStage(id, ev.target.value);
});

function changeStage(id, stage) {
  const c = findCompany(id);
  if (!c || c.stage === stage) return;
  const from = STAGES.find((s) => s.key === c.stage).label;
  const to = STAGES.find((s) => s.key === stage).label;
  store.setStage(id, stage);
  toast(`${esc(c.name)}：${from} → <b>${to}</b>${stage === 'offer' ? ' 🎉' : ''}`, { undo: true, tone: stage === 'offer' ? 'ok' : '' });
}

// 看板拖拽
let dragId = null;
companyView.addEventListener('dragstart', (ev) => {
  const card = ev.target.closest('.card');
  if (!card) return;
  dragId = card.dataset.id;
  ev.dataTransfer.effectAllowed = 'move';
  ev.dataTransfer.setData('text/plain', dragId);
  card.classList.add('is-dragging');
});
companyView.addEventListener('dragend', () => { dragId = null; $$('.is-dragging,.is-drop').forEach((x) => x.classList.remove('is-dragging', 'is-drop')); });
companyView.addEventListener('dragover', (ev) => {
  const col = ev.target.closest('.col');
  if (!col || !dragId) return;
  ev.preventDefault();
  $$('.col.is-drop').forEach((x) => x !== col && x.classList.remove('is-drop'));
  col.classList.add('is-drop');
});
companyView.addEventListener('drop', (ev) => {
  const col = ev.target.closest('.col');
  if (!col || !dragId) return;
  ev.preventDefault();
  changeStage(dragId, col.dataset.stage);
});

const findCompany = (id) => store.getData().companies.find((c) => c.id === id);

/* ---------------- 日程对话框 ---------------- */
const eventDialog = $('#eventDialog');
const eventForm = $('#eventForm');
$('#eventTypeSeg').innerHTML = Object.entries(EVENT_TYPES).map(([k, v]) =>
  `<button type="button" role="radio" data-type="${k}"><i class="dot t-${k}"></i>${v.short}</button>`).join('');
$('#eventTypeSeg').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-type]');
  if (b) setEventType(b.dataset.type);
});
function setEventType(t) {
  eventForm.type.value = t;
  $$('#eventTypeSeg [data-type]').forEach((b) => {
    b.classList.toggle('is-on', b.dataset.type === t);
    b.setAttribute('aria-checked', b.dataset.type === t);
  });
}

function openEventDialog(e = {}) {
  const isEdit = !!e.id;
  $('#eventDialogTitle').textContent = isEdit ? '编辑日程' : '新建日程';
  const companies = [...store.getData().companies].sort((a, b) => a.name.localeCompare(b.name, 'ja'));
  eventForm.companyId.innerHTML = `<option value="">— 不关联 —</option>${companies.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}`;
  eventForm.id.value = e.id || '';
  eventForm.date.value = e.date || ui.selected || todayStr();
  eventForm.time.value = e.time || '';
  eventForm.companyId.value = e.companyId || '';
  eventForm.title.value = e.title || '';
  eventForm.location.value = e.location || '';
  eventForm.note.value = e.note || '';
  eventForm.done.checked = !!e.done;
  setEventType(e.type || 'deadline');
  $('#deleteEventBtn').hidden = !isEdit;
  eventDialog.showModal();
  (isEdit ? eventForm.title : eventForm.companyId.options.length > 1 && !e.companyId ? eventForm.companyId : eventForm.title).focus();
}

eventForm.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const f = eventForm;
  if (!f.title.value.trim()) f.title.value = EVENT_TYPES[f.type.value].label;
  const payload = {
    id: f.id.value || undefined, date: f.date.value, time: f.time.value, type: f.type.value,
    companyId: f.companyId.value, title: f.title.value.trim(), location: f.location.value.trim(),
    note: f.note.value, done: f.done.checked,
  };
  store.upsertEvent(payload);
  eventDialog.close();
  if (!payload.id) {
    toast(`已添加日程 <span class="mono">${fmtMD(payload.date)}</span>`, { undo: true });
    if (payload.date !== ui.selected) selectDate(payload.date);
  } else toast('已保存');
});
$('#deleteEventBtn').onclick = () => {
  const id = eventForm.id.value;
  store.deleteEvent(id);
  eventDialog.close();
  toast('已删除日程', { undo: true, tone: 'warn' });
};

/* ---------------- 企业对话框 ---------------- */
const companyDialog = $('#companyDialog');
const companyForm = $('#companyForm');
companyForm.stage.innerHTML = STAGES.map((s) => `<option value="${s.key}">${s.label}</option>`).join('');
companyForm.priority.innerHTML = PRIORITIES.map((p) => `<option value="${p.key}">${p.label}</option>`).join('');

function openCompanyDialog(c = {}) {
  const isEdit = !!c.id;
  $('#companyDialogTitle').textContent = isEdit ? `编辑企业 · ${c.name}` : '新建企业';
  const inds = new Set([...INDUSTRY_PRESETS, ...store.getData().companies.map((x) => x.industry).filter(Boolean)]);
  $('#industryList').innerHTML = [...inds].map((i) => `<option value="${esc(i)}">`).join('');
  for (const k of ['id', 'name', 'industry', 'role', 'mypageUrl', 'loginId', 'filePath', 'memo']) companyForm[k].value = c[k] || '';
  companyForm.stage.value = c.stage || 'none';
  companyForm.priority.value = c.priority || 'B';
  $('#deleteCompanyBtn').hidden = !isEdit;
  renderLinked(c.id);
  companyDialog.showModal();
  companyForm.name.focus();
}

function renderLinked(id) {
  const box = $('#linkedEvents');
  if (!id) {
    box.innerHTML = '<p class="muted">保存后可在此查看和添加该企业的日程（ES締切、面试等）。</p>';
    return;
  }
  const today = todayStr();
  const list = store.getData().events.filter((e) => e.companyId === id)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
  box.innerHTML = `
    <div class="linked-head"><span>关联日程 <span class="mono">${list.length}</span></span>
      <button type="button" class="btn btn-sm" data-act="linked-add">＋ 添加日程</button></div>
    ${list.length ? `<ul>${list.map((e) => `<li class="s-${eventStatus(e, today)}" data-id="${e.id}">
      <span class="mono">${fmtMD(e.date)} ${e.time || '全天'}</span>
      <span class="type-tag t-${e.type}">${EVENT_TYPES[e.type].short}</span>
      <span class="grow">${esc(e.title)}</span>
      <span class="mono muted">${e.done ? '✓' : countdown(e.date, today)}</span>
      <button type="button" class="icon-btn" data-act="linked-edit" title="编辑">✎</button></li>`).join('')}</ul>` : ''}`;
}
$('#linkedEvents').addEventListener('click', (ev) => {
  const act = ev.target.closest('[data-act]')?.dataset.act;
  const cid = companyForm.id.value;
  if (act === 'linked-add') { companyDialog.close(); openEventDialog({ companyId: cid, date: ui.selected }); }
  if (act === 'linked-edit') {
    const id = ev.target.closest('[data-id]').dataset.id;
    companyDialog.close();
    openEventDialog(store.getData().events.find((e) => e.id === id));
  }
});

companyForm.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const f = companyForm;
  const name = f.name.value.trim();
  if (!name) return f.name.focus();
  const dup = store.getData().companies.find((c) => c.name === name && c.id !== f.id.value);
  if (dup && !confirm(`已存在同名企业「${name}」，仍要保存吗？`)) return;
  const payload = {
    name, industry: f.industry.value.trim(), role: f.role.value.trim(), stage: f.stage.value,
    priority: f.priority.value, mypageUrl: f.mypageUrl.value.trim(), loginId: f.loginId.value.trim(),
    filePath: f.filePath.value.trim(), memo: f.memo.value,
  };
  if (f.id.value) payload.id = f.id.value;
  const isNew = !payload.id;
  const id = store.upsertCompany(payload);
  companyDialog.close();
  if (isNew) {
    toast(`已添加 ${esc(name)} · <a href="#" data-new-ev="${id}">为它添加日程 →</a>`, { undo: true });
  } else toast('已保存');
});
$('#toasts').addEventListener('click', (ev) => {
  const a = ev.target.closest('[data-new-ev]');
  if (a) { ev.preventDefault(); openEventDialog({ companyId: a.dataset.newEv, date: ui.selected, type: 'deadline' }); }
});
$('#deleteCompanyBtn').onclick = () => {
  const id = companyForm.id.value;
  const c = findCompany(id);
  const n = store.getData().events.filter((e) => e.companyId === id).length;
  let withEvents = false;
  if (n) {
    withEvents = confirm(`「${c.name}」关联了 ${n} 条日程。\n\n确定 = 一并删除这些日程\n取消 = 仅删除企业，日程保留为“未关联”`);
  } else if (!confirm(`删除「${c.name}」？`)) return;
  store.deleteCompany(id, { withEvents });
  companyDialog.close();
  toast(`已删除 ${esc(c.name)}`, { undo: true, tone: 'warn' });
};

// 对话框通用：关闭按钮、⌘/Ctrl+Enter 提交、点击遮罩关闭
for (const dlg of $$('dialog')) {
  dlg.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-close]') || ev.target === dlg) dlg.close();
  });
  dlg.addEventListener('keydown', (ev) => {
    if ((ev.metaKey || ev.ctrlKey) && ev.key === 'Enter') {
      ev.preventDefault();
      dlg.querySelector('form')?.requestSubmit();
    }
  });
}

/* ---------------- 年度 ---------------- */
$('#yearList').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-year]');
  if (!b) return;
  store.setYear(Number(b.dataset.year));
  ui.filter = { stage: 'all', industry: 'all', q: '' };
  $('#searchInput').value = '';
  toast(`已切换到 ${b.dataset.year} 年度`);
});
$('#addYearBtn').onclick = () => {
  const def = Math.max(...store.getYears()) + 1;
  const v = prompt('新建年度（如 2027 卒用 2027）：', String(def));
  if (v == null) return;
  const y = Number(v.trim());
  if (!store.addYear(y)) return alert('请输入 2000~2100 之间的年份');
  store.setYear(y);
  toast(`已创建并切换到 ${y} 年度`);
};
$('#clearYearBtn').onclick = () => {
  const y = store.getYear();
  if (!confirm(`清空 ${y} 年度的全部企业和日程？\n（可通过提示条“撤销”恢复；建议先导出 JSON 备份）`)) return;
  store.clearYear();
  toast(`已清空 ${y} 年度`, { undo: true, tone: 'warn' });
};

function loadSample() {
  const s = buildSample();
  store.commit((d) => { d.companies.push(...s.companies); d.events.push(...s.events); });
  toast('已载入示例数据（可随时“清空本年度数据”）', { undo: true });
}

/* ---------------- 备份 / 恢复 / Excel ---------------- */
$('#exportJsonBtn').onclick = () => {
  download(`shukatsu-backup_${stamp()}.json`, JSON.stringify(store.exportAll(), null, 2));
  localStorage.setItem('shukatsu.v1.lastBackup', new Date().toISOString());
  toast('已导出全部年度的 JSON 备份', { tone: 'ok' });
};
let pendingImport = null;
$('#importJsonBtn').onclick = () => $('#importFile').click();
$('#importFile').onchange = async (ev) => {
  const file = ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  try {
    pendingImport = store.parseBackup(JSON.parse(await file.text()));
  } catch (err) {
    return toast(`导入失败：${esc(err.message)}`, { tone: 'warn' });
  }
  $('#importSummary').innerHTML = `<p>文件 <b>${esc(file.name)}</b> 包含：</p><ul>${Object.entries(pendingImport).map(([y, d]) => {
    const cur = store.yearSummary(Number(y));
    return `<li><b class="mono">${y}</b> 年度：企业 <span class="mono">${d.companies.length}</span>，日程 <span class="mono">${d.events.length}</span>
      <small class="muted">（当前本地：${cur.companies} / ${cur.events}）</small></li>`;
  }).join('')}</ul><p class="muted">“覆盖”会用备份替换对应年度的本地数据；“合并”按条目 ID 合并。</p>`;
  $('#importDialog').showModal();
};
const doImport = (mode) => {
  store.importYears(pendingImport, mode);
  $('#importDialog').close();
  toast(mode === 'merge' ? '已合并导入' : '已从备份恢复', { tone: 'ok' });
};
$('#importMergeBtn').onclick = () => doImport('merge');
$('#importReplaceBtn').onclick = () => doImport('replace');

$('#exportXlsxBtn').onclick = () => {
  try {
    exportXlsx(store.getData(), store.getYear());
    toast('已导出 Excel（企业进度 / 日程 / 阶段统计）', { tone: 'ok' });
  } catch (err) {
    toast(esc(err.message), { tone: 'warn' });
  }
};

/* ---------------- 统计折叠 ---------------- */
const statsEl = $('#stats');
statsEl.open = ui.statsOpen;
statsEl.addEventListener('toggle', () => {
  ui.statsOpen = statsEl.open;
  saveUi();
  if (statsEl.open) renderStats($('#statsSummary'), $('#statsTable'), store.getData().companies);
});

/* ---------------- 提醒 ---------------- */
function syncNotifyUi() {
  const p = notify.permission();
  $('#notifyToggle').checked = notify.isOn();
  $('#notifyToggle').disabled = p === 'unsupported' || p === 'denied';
  $('#notifyLabel').textContent = p === 'unsupported' ? '当前浏览器不支持' : p === 'denied' ? '通知已被浏览器禁止' : notify.isOn() ? '已开启（页面打开时）' : '浏览器通知';
}
$('#notifyToggle').onchange = async (ev) => {
  if (ev.target.checked) {
    const p = await notify.enable();
    if (p !== 'granted') toast('未获得通知权限', { tone: 'warn' });
  } else notify.disable();
  syncNotifyUi();
};

/* ---------------- 导航高亮 ---------------- */
const navLinks = $$('.nav a');
const io = new IntersectionObserver((entries) => {
  for (const en of entries) {
    if (en.isIntersecting) navLinks.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === `#${en.target.id}`));
  }
}, { rootMargin: '-35% 0px -60% 0px' });
['overview', 'schedule', 'companies', 'stats'].forEach((id) => io.observe(document.getElementById(id)));
$('.nav').addEventListener('click', (ev) => {
  const a = ev.target.closest('a');
  if (a?.getAttribute('href') === '#stats') statsEl.open = true;
});

/* ---------------- 快捷键 ---------------- */
document.addEventListener('keydown', (ev) => {
  if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
  if (document.querySelector('dialog[open]')) return;
  const tag = ev.target.tagName;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || ev.target.isContentEditable) {
    if (ev.key === 'Escape') ev.target.blur();
    return;
  }
  switch (ev.key) {
    case 'n': case 'N': ev.preventDefault(); openEventDialog({ date: ui.selected }); break;
    case 'c': case 'C': ev.preventDefault(); openCompanyDialog(); break;
    case '/': ev.preventDefault(); $('#searchInput').focus(); $('#companies').scrollIntoView({ behavior: 'smooth', block: 'start' }); break;
    case 'ArrowLeft': shiftMonth(-1); break;
    case 'ArrowRight': shiftMonth(1); break;
    case 't': case 'T': selectDate(todayStr()); break;
    default:
  }
});

document.addEventListener('click', (ev) => {
  const act = ev.target.closest('.topbar [data-act]')?.dataset.act;
  if (act === 'new-event') openEventDialog({ date: ui.selected });
  if (act === 'new-company') openCompanyDialog();
});
companyView.addEventListener('click', (ev) => {
  if (ev.target.closest('[data-act="new-company"]')) openCompanyDialog();
});

/* ---------------- 启动 ---------------- */
store.init();
store.subscribe((_, meta) => {
  if (meta.yearChanged) ui.selected = ui.selected || todayStr();
  renderAll();
  if (meta.external) toast('已同步其他标签页的修改');
});
renderAll();
syncNotifyUi();
notify.start(() => store.getData());
store.subscribe(() => notify.check());

// 跨过午夜时自动刷新“今天”相关状态
let lastDay = todayStr();
setInterval(() => {
  if (todayStr() !== lastDay) { lastDay = todayStr(); renderAll(); }
}, 60 * 1000);

// 备份提醒：超过 14 天未备份且有数据
const lb = localStorage.getItem('shukatsu.v1.lastBackup');
if (store.getData().companies.length && (!lb || Date.now() - new Date(lb).getTime() > 14 * 864e5)) {
  setTimeout(() => toast('提示：已超过 14 天未导出 JSON 备份，清理浏览器缓存会丢失数据'), 1200);
}

window.__appBooted = true;
