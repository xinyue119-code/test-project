// 企业投递进度：筛选、列表视图、看板视图
import { STAGES, STAGE_INDEX, EVENT_TYPES } from './constants.js';
import { esc, fmtMD, countdown, todayStr, safeUrl, hostOf } from './utils.js';
import { nextNodeMap, eventStatus } from './derive.js';

export function filterCompanies(data, f) {
  const q = f.q.trim().toLowerCase();
  return data.companies.filter((c) => {
    if (f.stage !== 'all' && c.stage !== f.stage) return false;
    if (f.industry !== 'all' && (c.industry || '(未分类)') !== f.industry) return false;
    if (q) {
      const hay = [c.name, c.industry, c.role, c.memo, c.loginId, c.filePath].join(' ').toLowerCase();
      if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return true;
  });
}

export function industriesOf(data) {
  return [...new Set(data.companies.map((c) => c.industry || '(未分类)'))].sort((a, b) => a.localeCompare(b, 'ja'));
}

export function renderStageChips(root, data, f) {
  const base = filterCompanies(data, { ...f, stage: 'all' });
  const count = (k) => base.filter((c) => c.stage === k).length;
  root.innerHTML = [
    `<button type="button" class="chip-filter ${f.stage === 'all' ? 'is-on' : ''}" data-stage="all">全部 <span class="mono">${base.length}</span></button>`,
    ...STAGES.map((s) => `<button type="button" class="chip-filter tone-${s.tone} ${f.stage === s.key ? 'is-on' : ''}" data-stage="${s.key}" ${count(s.key) ? '' : 'data-zero'}>${s.label} <span class="mono">${count(s.key)}</span></button>`),
  ].join('');
}

function nextCell(e, today) {
  if (!e) return '<span class="muted">—</span>';
  const st = eventStatus(e, today);
  return `<div class="next s-${st}">
    <span class="mono">${fmtMD(e.date)}${e.time ? ' ' + e.time : ''}</span>
    <span class="next-cd mono">${countdown(e.date, today)}</span>
    <small>${EVENT_TYPES[e.type].short} · ${esc(e.title)}</small>
  </div>`;
}

const stageSelect = (c) => `
  <select class="stage-select tone-${STAGES[STAGE_INDEX[c.stage]].tone}" data-act="stage" aria-label="选考阶段">
    ${STAGES.map((s) => `<option value="${s.key}" ${s.key === c.stage ? 'selected' : ''}>${s.label}</option>`).join('')}
  </select>`;

export function sortCompanies(list, nextMap, sort) {
  const dir = sort.dir;
  const keyFns = {
    name: (c) => c.name,
    industry: (c) => c.industry || '￿',
    stage: (c) => String(STAGE_INDEX[c.stage]).padStart(2, '0'),
    priority: (c) => c.priority,
    next: (c) => { const e = nextMap.get(c.id); return e ? e.date + (e.time || '24:00') : '￿'; },
  };
  const fn = keyFns[sort.key] || keyFns.next;
  return [...list].sort((a, b) => fn(a).localeCompare(fn(b), 'ja') * dir || a.name.localeCompare(b.name, 'ja'));
}

export function renderTable(root, data, f, sort) {
  const today = todayStr();
  const nextMap = nextNodeMap(data.events);
  const list = sortCompanies(filterCompanies(data, f), nextMap, sort);
  const th = (key, label, cls = '') => {
    const on = sort.key === key;
    return `<th class="${cls}"><button type="button" class="th-sort ${on ? 'is-on' : ''}" data-sort="${key}">${label}<i>${on ? (sort.dir > 0 ? '↑' : '↓') : '↕'}</i></button></th>`;
  };
  if (!data.companies.length) {
    root.innerHTML = `<div class="empty"><p>还没有登记企业。</p>
      <button type="button" class="btn btn-sm btn-primary" data-act="new-company">+ 新建企业</button>
      <button type="button" class="btn btn-sm" data-act="load-sample">载入示例数据</button></div>`;
    return;
  }
  if (!list.length) {
    root.innerHTML = '<div class="empty"><p>没有符合筛选条件的企业。</p><button type="button" class="btn btn-sm" data-act="clear-filter">清除筛选</button></div>';
    return;
  }
  root.innerHTML = `
  <div class="table-wrap">
  <table class="ctable">
    <thead><tr>
      ${th('priority', '志望', 'col-pri')}
      ${th('name', '企业名称 / 岗位', 'col-name')}
      ${th('industry', '行业', 'col-ind')}
      ${th('stage', '选考阶段', 'col-stage')}
      ${th('next', '下一节点', 'col-next')}
      <th class="col-mp">マイページ / 登录ID</th>
      <th class="col-file">简历/ES 文件</th>
      <th class="col-act"><span class="sr-only">操作</span></th>
    </tr></thead>
    <tbody>
    ${list.map((c) => {
      const url = safeUrl(c.mypageUrl);
      return `<tr data-id="${c.id}" class="${c.stage === 'out' ? 'is-out' : ''} ${c.stage === 'offer' ? 'is-offer' : ''}">
        <td class="col-pri"><span class="pri pri-${c.priority}" title="志望度 ${c.priority}">${c.priority}</span></td>
        <td class="col-name"><b>${esc(c.name)}</b>${c.role ? `<small>${esc(c.role)}</small>` : ''}${c.memo ? `<small class="memo" title="${esc(c.memo)}">📝 ${esc(c.memo)}</small>` : ''}</td>
        <td class="col-ind">${c.industry ? `<span class="ind-tag">${esc(c.industry)}</span>` : '<span class="muted">—</span>'}</td>
        <td class="col-stage">${stageSelect(c)}</td>
        <td class="col-next">${nextCell(nextMap.get(c.id), today)}</td>
        <td class="col-mp">
          ${url ? `<a class="link" href="${esc(url)}" target="_blank" rel="noopener" title="${esc(url)}">${esc(hostOf(url))} ↗</a>` : '<span class="muted">—</span>'}
          ${c.loginId ? `<button type="button" class="copy" data-copy="${esc(c.loginId)}" title="复制登录ID">${esc(c.loginId)}<i>⧉</i></button>` : ''}
        </td>
        <td class="col-file">${c.filePath ? `<button type="button" class="copy path" data-copy="${esc(c.filePath)}" title="复制路径：${esc(c.filePath)}">${esc(c.filePath)}<i>⧉</i></button>` : '<span class="muted">—</span>'}</td>
        <td class="col-act">
          <button type="button" class="icon-btn" data-act="add-event-for" title="为该企业添加日程">＋</button>
          <button type="button" class="icon-btn" data-act="edit-company" title="编辑">✎</button>
        </td>
      </tr>`;
    }).join('')}
    </tbody>
  </table></div>
  <p class="table-foot muted">显示 <span class="mono">${list.length}</span> / <span class="mono">${data.companies.length}</span> 家 · 双击行编辑 · 阶段可直接在表内切换</p>`;
}

export function renderBoard(root, data, f) {
  const today = todayStr();
  const nextMap = nextNodeMap(data.events);
  const list = filterCompanies(data, { ...f, stage: 'all' });
  const stages = f.stage === 'all' ? STAGES : STAGES.filter((s) => s.key === f.stage);
  root.innerHTML = `<div class="board" style="--cols:${stages.length}">
    ${stages.map((s) => {
      const items = sortCompanies(list.filter((c) => c.stage === s.key), nextMap, { key: 'next', dir: 1 });
      return `<section class="col tone-${s.tone}" data-stage="${s.key}">
        <header><span>${s.label}</span><span class="mono">${items.length}</span></header>
        <div class="col-body">
          ${items.map((c) => {
            const e = nextMap.get(c.id);
            const st = e ? eventStatus(e, today) : '';
            return `<article class="card" draggable="true" data-id="${c.id}" tabindex="0">
              <div class="card-top"><b>${esc(c.name)}</b><span class="pri pri-${c.priority}">${c.priority}</span></div>
              ${c.industry || c.role ? `<small>${esc([c.industry, c.role].filter(Boolean).join(' · '))}</small>` : ''}
              ${e ? `<div class="card-next s-${st}"><span class="mono">${fmtMD(e.date)} ${countdown(e.date, today)}</span> ${EVENT_TYPES[e.type].short}</div>` : ''}
            </article>`;
          }).join('') || '<p class="col-empty">拖拽卡片到此</p>'}
        </div>
      </section>`;
    }).join('')}
  </div>
  <p class="table-foot muted">拖拽卡片可切换阶段 · 双击卡片编辑</p>`;
}
