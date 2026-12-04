// 渲染：KPI、日历、当日详情、待办清单
import { EVENT_TYPES, STAGES } from './constants.js';
import { esc, fmtMD, weekdayJa, diffDays, countdown, todayStr, ymd, addDays, pad, safeUrl, WEEK_JA } from './utils.js';
import { holidayName } from './holidays.js';
import { eventStatus, STATUS_LABEL, byUrgency, eventsByDate } from './derive.js';

const typeTag = (type) => `<span class="type-tag t-${type}">${EVENT_TYPES[type].short}</span>`;

function relDay(dateStr, today) {
  const n = diffDays(dateStr, today);
  if (n === 0) return '今天';
  if (n === 1) return '明天';
  if (n === 2) return '后天';
  if (n === -1) return '昨天';
  return n > 0 ? `${n} 天后` : `${-n} 天前`;
}

/* ---------------- KPI ---------------- */
export function renderKpis(root, k) {
  const card = (label, value, sub, extra = '') => `
    <div class="kpi ${extra}">
      <div class="kpi-label">${label}</div>
      <div class="kpi-value mono">${value}</div>
      <div class="kpi-sub">${sub}</div>
    </div>`;
  root.innerHTML = [
    card('投递总数', k.applied, `登记企业 <span class="mono">${k.total}</span> 家`),
    card('进行中企业', k.active, `面试阶段 <span class="mono">${k.interviewsAhead}</span> 家`),
    card('本周待办日程', k.weekTodo,
      k.overdue
        ? `<span class="txt-red">逾期未处理 <span class="mono">${k.overdue}</span> 项</span>`
        : `<span class="mono">${fmtMD(k.ws)}–${fmtMD(k.we)}</span>`,
      k.overdue ? 'has-alert' : ''),
    card('已获内定', k.offers, k.offers ? '<span class="txt-green">● 已有保底</span>' : '继续加油', k.offers ? 'is-offer' : ''),
  ].join('');
}

/* ---------------- 日历 ---------------- */
export function renderCalendar(root, { viewY, viewM, selected, data }) {
  const today = todayStr();
  const map = eventsByDate(data.events);
  const cname = new Map(data.companies.map((c) => [c.id, c.name]));
  const first = new Date(viewY, viewM, 1);
  const start = addDays(first, -first.getDay()); // 日曜始まり
  const weeks = Math.ceil((first.getDay() + new Date(viewY, viewM + 1, 0).getDate()) / 7);

  const head = WEEK_JA.map((w, i) =>
    `<div class="cal-wd ${i === 0 ? 'is-sun' : i === 6 ? 'is-sat' : ''}">${w}</div>`).join('');

  let cells = '';
  for (let i = 0; i < weeks * 7; i++) {
    const d = addDays(start, i);
    const ds = ymd(d);
    const hol = holidayName(ds);
    const list = map.get(ds) || [];
    const cls = [
      'cal-day',
      d.getMonth() !== viewM && 'is-out',
      ds === today && 'is-today',
      ds === selected && 'is-selected',
      ds < today && 'is-past',
      (d.getDay() === 0 || hol) && 'is-sun',
      d.getDay() === 6 && !hol && 'is-sat',
    ].filter(Boolean).join(' ');
    const chips = list.slice(0, 3).map((e) => {
      const label = cname.get(e.companyId) || e.title || EVENT_TYPES[e.type].short;
      return `<span class="chip t-${e.type} ${e.done ? 'is-done' : ''}" title="${esc(`${e.time || '全天'} ${EVENT_TYPES[e.type].label}：${cname.get(e.companyId) || ''} ${e.title}`)}"><i></i>${e.time ? `<b class="mono">${e.time}</b>` : ''}${esc(label)}</span>`;
    }).join('');
    const more = list.length > 3 ? `<span class="chip-more mono">+${list.length - 3}</span>` : '';
    const dots = list.slice(0, 4).map((e) => `<i class="dot t-${e.type} ${e.done ? 'is-done' : ''}"></i>`).join('');
    const aria = `${d.getMonth() + 1}月${d.getDate()}日 ${WEEK_JA[d.getDay()]}曜${hol ? ' ' + hol : ''}，${list.length} 项安排`;
    cells += `
      <button type="button" class="${cls}" data-date="${ds}" aria-label="${aria}" aria-pressed="${ds === selected}">
        <span class="cal-top"><span class="cal-num mono">${d.getDate()}</span>${hol ? `<span class="cal-hol">${hol}</span>` : ''}</span>
        <span class="cal-chips">${chips}${more}</span>
        <span class="cal-dots">${dots}</span>
      </button>`;
  }
  root.innerHTML = `<div class="cal-grid cal-head">${head}</div><div class="cal-grid cal-body" style="--weeks:${weeks}">${cells}</div>`;
}

/* ---------------- 当日详情 ---------------- */
export function renderDayPanel(root, { selected, data }) {
  const today = todayStr();
  const cname = new Map(data.companies.map((c) => [c.id, c.name]));
  const list = (eventsByDate(data.events).get(selected) || []);
  const hol = holidayName(selected);
  const rows = list.map((e) => {
    const st = eventStatus(e, today);
    const loc = safeUrl(e.location) && /^https?:/i.test(e.location.trim())
      ? `<a href="${esc(safeUrl(e.location))}" target="_blank" rel="noopener" class="link">会议链接 ↗</a>`
      : esc(e.location);
    return `
      <li class="day-item ${e.done ? 'is-done' : ''}" data-id="${e.id}">
        <label class="check" title="标记完成"><input type="checkbox" data-act="toggle" ${e.done ? 'checked' : ''}><span></span></label>
        <span class="day-time mono">${e.time || '全天'}</span>
        ${typeTag(e.type)}
        <span class="day-title">
          ${cname.get(e.companyId) ? `<b>${esc(cname.get(e.companyId))}</b>` : ''}
          <span>${esc(e.title)}</span>
          ${loc ? `<small>${loc}</small>` : ''}
        </span>
        ${st === 'overdue' ? '<span class="status s-overdue">已逾期</span>' : ''}
        <button type="button" class="icon-btn" data-act="edit-event" title="编辑">✎</button>
      </li>`;
  }).join('');

  root.innerHTML = `
    <div class="day-head">
      <div>
        <span class="mono day-date">${fmtMD(selected)}</span>
        <span class="day-wd">(${weekdayJa(selected)})</span>
        ${hol ? `<span class="hol-tag">${hol}</span>` : ''}
        <span class="day-rel">${relDay(selected, today)}</span>
      </div>
      <span class="muted"><span class="mono">${list.length}</span> 项安排</span>
    </div>
    ${list.length ? `<ul class="day-list">${rows}</ul>` : '<p class="day-empty">当天暂无安排 · 在下方快速添加，或双击日历格子</p>'}
    <form class="quick-add" id="quickAdd" autocomplete="off">
      <select name="type" aria-label="类型">
        <option value="auto">自动识别</option>
        ${Object.entries(EVENT_TYPES).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}
      </select>
      <input name="text" placeholder="例：14:00 青葉 一面　/　ES締切 東和　（回车添加）" aria-label="快速添加日程">
      <button type="submit" class="btn btn-sm">添加</button>
      <button type="button" class="btn btn-sm btn-ghost" data-act="new-event-full" title="打开完整表单">详细…</button>
    </form>`;
}

/** 快速添加解析：时间 / 类型关键词 / 企业名模糊匹配 */
export function parseQuickAdd(text, companies, forcedType = 'auto') {
  let t = text.trim();
  let time = '';
  const tm = t.match(/(^|\s)(\d{1,2})[:：](\d{2})(?=\s|$)/);
  if (tm) {
    const h = Number(tm[2]), m = Number(tm[3]);
    if (h < 24 && m < 60) { time = `${pad(h)}:${pad(m)}`; t = t.replace(tm[0], ' ').trim(); }
  }
  let type = forcedType;
  if (type === 'auto') {
    if (/WEB|SPI|玉手箱|テスト|笔试|筆記|適性|GAB|CAB/i.test(t)) type = 'test';
    else if (/締切|〆|截止|deadline|エントリー|提出/i.test(t) || /(^|[^A-Za-z])ES([^A-Za-z]|$)/.test(t)) type = 'deadline';
    else if (/面接|面试|一面|二面|三面|最終|最终|面談|GD|グループ/i.test(t)) type = 'interview';
    else if (/説明会|说明会|セミナー|座谈|座談|OB|OG|インターン|イベント/i.test(t)) type = 'seminar';
    else type = 'other';
  }
  // 企业匹配：全文包含企业名，或某个词是企业名的一部分（≥2 字）
  let company = null, matched = '';
  const tokens = t.split(/\s+/).filter((x) => x.length >= 2);
  for (const c of companies) {
    if (t.includes(c.name) && c.name.length > matched.length) { company = c; matched = c.name; }
  }
  if (!company) {
    for (const tok of tokens) {
      const c = companies.find((x) => x.name.includes(tok));
      if (c) { company = c; matched = tok; break; }
    }
  }
  let title = matched ? t.replace(matched, ' ').replace(/\s+/g, ' ').trim() : t;
  if (!title) title = EVENT_TYPES[type].label;
  return { time, type, title, companyId: company ? company.id : '' };
}

/* ---------------- 近期截止与待办 ---------------- */
export function renderAgenda(root, { data, range, showDone }) {
  const today = todayStr();
  const end = ymd(addDays(today, range));
  const doneFrom = ymd(addDays(today, -7));
  const cmap = new Map(data.companies.map((c) => [c.id, c]));
  const items = data.events.filter((e) => {
    if (e.done) return showDone && e.date >= doneFrom && e.date <= end;
    return e.date <= end; // 未完成：含全部逾期
  }).sort(byUrgency(today));

  if (!items.length) {
    root.innerHTML = `<div class="empty">
      <p>未来 <span class="mono">${range}</span> 天内没有待办 🎉</p>
      ${data.companies.length ? '' : '<button type="button" class="btn btn-sm" data-act="load-sample">载入示例数据看看效果</button>'}
    </div>`;
    return;
  }

  // 分组：已逾期 / 按日期 / 已完成
  const groups = [];
  let cur = null;
  for (const e of items) {
    const st = eventStatus(e, today);
    const key = st === 'overdue' ? 'overdue' : st === 'done' ? 'done' : e.date;
    if (!cur || cur.key !== key) {
      let title;
      if (key === 'overdue') title = '<span class="txt-red">已逾期</span>';
      else if (key === 'done') title = '已完成（近 7 天）';
      else title = `${relDay(e.date, today)} <span class="mono">${fmtMD(e.date)}</span> ${weekdayJa(e.date)}${holidayName(e.date) ? ` · ${holidayName(e.date)}` : ''}`;
      cur = { key, title, list: [] };
      groups.push(cur);
    }
    cur.list.push(e);
  }

  root.innerHTML = groups.map((g) => `
    <div class="ag-group">
      <div class="ag-group-title"><span>${g.title}</span><span class="mono">${g.list.length}</span></div>
      <ul>${g.list.map((e) => agendaItem(e, cmap.get(e.companyId), today)).join('')}</ul>
    </div>`).join('');
}

function agendaItem(e, company, today) {
  const st = eventStatus(e, today);
  const url = company && safeUrl(company.mypageUrl);
  return `
    <li class="ag-item s-${st}" data-id="${e.id}" data-date="${e.date}">
      <label class="check" title="${e.done ? '取消完成' : '标记完成'}"><input type="checkbox" data-act="toggle" ${e.done ? 'checked' : ''}><span></span></label>
      <div class="ag-main" data-act="edit-event" title="点击编辑">
        <div class="ag-title">${typeTag(e.type)}<span>${company ? `<b>${esc(company.name)}</b> ` : ''}${esc(e.title)}</span></div>
        <div class="ag-sub">
          <span class="mono">${fmtMD(e.date)} ${weekdayJa(e.date)}${e.time ? ' ' + e.time : ''}</span>
          ${company ? `<span>${esc(STAGES.find((s) => s.key === company.stage)?.label || '')}</span>` : ''}
          ${url ? `<a class="link" href="${esc(url)}" target="_blank" rel="noopener" data-stop>MyPage ↗</a>` : ''}
        </div>
      </div>
      <div class="ag-right">
        <span class="ag-cd mono">${st === 'done' ? '✓' : countdown(e.date, today)}</span>
        <span class="status s-${st}">${STATUS_LABEL[st]}</span>
      </div>
    </li>`;
}
