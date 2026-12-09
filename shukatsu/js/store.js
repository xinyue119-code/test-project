// localStorage 存储：按年度隔离，单级撤销，多标签页同步
import { STAGE_INDEX, STAGES, EVENT_TYPES } from './constants.js';
import { uid, todayStr } from './utils.js';

const NS = 'shukatsu.v1';
const KEY_YEARS = `${NS}.years`;
const KEY_CUR = `${NS}.currentYear`;
const dataKey = (y) => `${NS}.data.${y}`;

const listeners = new Set();
let year;
let data;
let lastSaved = null;

const emptyData = () => ({ companies: [], events: [] });

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function normCompany(c) {
  const stage = STAGE_INDEX[c.stage] != null ? c.stage : 'none';
  const idx = STAGE_INDEX[stage];
  return {
    id: c.id || uid(),
    name: String(c.name || '').trim() || '(未命名企业)',
    industry: String(c.industry || '').trim(),
    role: String(c.role || '').trim(),
    priority: ['A', 'B', 'C'].includes(c.priority) ? c.priority : 'B',
    stage,
    // 曾到达的最高前进阶段（0~6），用于漏斗统计；落选后保留
    maxStage: Math.max(Number(c.maxStage) || 0, idx <= 6 ? idx : 0),
    mypageUrl: String(c.mypageUrl || '').trim(),
    loginId: String(c.loginId || '').trim(),
    filePath: String(c.filePath || '').trim(),
    memo: String(c.memo || ''),
    createdAt: c.createdAt || new Date().toISOString(),
    updatedAt: c.updatedAt || new Date().toISOString(),
  };
}

function normEvent(e) {
  return {
    id: e.id || uid(),
    date: /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : todayStr(),
    time: /^\d{2}:\d{2}$/.test(e.time || '') ? e.time : '',
    type: EVENT_TYPES[e.type] ? e.type : 'other',
    title: String(e.title || '').trim(),
    companyId: e.companyId || '',
    location: String(e.location || '').trim(),
    note: String(e.note || ''),
    done: !!e.done,
  };
}

function normData(d) {
  const out = emptyData();
  if (d && Array.isArray(d.companies)) out.companies = d.companies.map(normCompany);
  if (d && Array.isArray(d.events)) out.events = d.events.map(normEvent);
  const ids = new Set(out.companies.map((c) => c.id));
  out.events.forEach((e) => { if (e.companyId && !ids.has(e.companyId)) e.companyId = ''; });
  return out;
}

function persist() {
  try {
    localStorage.setItem(dataKey(year), JSON.stringify(data));
    lastSaved = new Date();
    return true;
  } catch (err) {
    console.error(err);
    alert('保存失败：浏览器存储空间不足或被禁用。请立即“导出 JSON 备份”。');
    return false;
  }
}

function emit(meta = {}) {
  listeners.forEach((fn) => fn(data, meta));
}

export function init() {
  const nowY = new Date().getFullYear();
  let years = readJSON(KEY_YEARS, null);
  if (!Array.isArray(years) || !years.length) years = [nowY];
  years = [...new Set(years.map(Number))].sort();
  localStorage.setItem(KEY_YEARS, JSON.stringify(years));
  const cur = Number(localStorage.getItem(KEY_CUR));
  year = years.includes(cur) ? cur : years[years.length - 1];
  data = normData(readJSON(dataKey(year), emptyData()));

  // 其他标签页修改了同一年度 → 同步
  window.addEventListener('storage', (ev) => {
    if (ev.key === dataKey(year)) {
      data = normData(readJSON(dataKey(year), emptyData()));
      emit({ external: true });
    } else if (ev.key === KEY_YEARS) {
      emit({ external: true });
    }
  });
}

export const subscribe = (fn) => (listeners.add(fn), () => listeners.delete(fn));
export const getData = () => data;
export const getYear = () => year;
export const getLastSaved = () => lastSaved;
export const getYears = () => readJSON(KEY_YEARS, [year]).map(Number).sort();

export function setYear(y) {
  y = Number(y);
  if (!getYears().includes(y)) addYear(y);
  year = y;
  localStorage.setItem(KEY_CUR, String(y));
  data = normData(readJSON(dataKey(y), emptyData()));
  undoSnapshot = null;
  emit({ yearChanged: true });
}

export function addYear(y) {
  y = Number(y);
  if (!Number.isInteger(y) || y < 2000 || y > 2100) return false;
  const years = getYears();
  if (!years.includes(y)) {
    years.push(y);
    years.sort();
    localStorage.setItem(KEY_YEARS, JSON.stringify(years));
  }
  return true;
}

export function yearSummary(y) {
  const d = y === year ? data : readJSON(dataKey(y), emptyData());
  return { companies: (d.companies || []).length, events: (d.events || []).length };
}

/* ---------- 修改与撤销 ---------- */
let undoSnapshot = null;

/** 执行修改：自动保存并通知；返回可用于撤销的函数 */
export function commit(mutator, meta = {}) {
  const snapshot = JSON.stringify(data);
  mutator(data);
  data = normData(data);
  persist();
  undoSnapshot = snapshot;
  emit(meta);
  return undo;
}

export function undo() {
  if (!undoSnapshot) return false;
  data = normData(JSON.parse(undoSnapshot));
  undoSnapshot = null;
  persist();
  emit({ undo: true });
  return true;
}

/* ---------- 企业 ---------- */
export function upsertCompany(input) {
  let id = input.id;
  commit((d) => {
    const now = new Date().toISOString();
    const existing = id && d.companies.find((c) => c.id === id);
    if (existing) {
      const nextStage = input.stage ?? existing.stage;
      Object.assign(existing, input, { updatedAt: now });
      const idx = STAGE_INDEX[nextStage];
      if (idx <= 6) existing.maxStage = Math.max(existing.maxStage || 0, idx);
    } else {
      id = uid();
      d.companies.push({ ...input, id, createdAt: now, updatedAt: now });
    }
  });
  return id;
}

export function setStage(id, stage) {
  return commit((d) => {
    const c = d.companies.find((x) => x.id === id);
    if (!c) return;
    c.stage = stage;
    c.updatedAt = new Date().toISOString();
    const idx = STAGE_INDEX[stage];
    if (idx <= 6) c.maxStage = Math.max(c.maxStage || 0, idx);
  });
}

export function deleteCompany(id, { withEvents = false } = {}) {
  return commit((d) => {
    d.companies = d.companies.filter((c) => c.id !== id);
    if (withEvents) d.events = d.events.filter((e) => e.companyId !== id);
    else d.events.forEach((e) => { if (e.companyId === id) e.companyId = ''; });
  });
}

/* ---------- 日程 ---------- */
export function upsertEvent(input) {
  let id = input.id;
  commit((d) => {
    const existing = id && d.events.find((e) => e.id === id);
    if (existing) Object.assign(existing, input);
    else {
      id = uid();
      d.events.push({ ...input, id });
    }
  });
  return id;
}

export function toggleEvent(id, done) {
  return commit((d) => {
    const e = d.events.find((x) => x.id === id);
    if (e) e.done = done ?? !e.done;
  });
}

export function deleteEvent(id) {
  return commit((d) => { d.events = d.events.filter((e) => e.id !== id); });
}

export function clearYear() {
  return commit((d) => { d.companies = []; d.events = []; });
}

/* ---------- 备份 / 恢复 ---------- */
export function exportAll() {
  const years = {};
  for (const y of getYears()) years[y] = y === year ? data : normData(readJSON(dataKey(y), emptyData()));
  return {
    app: 'shukatsu-desk',
    version: 1,
    exportedAt: new Date().toISOString(),
    currentYear: year,
    stages: STAGES.map((s) => s.key),
    years,
  };
}

/** 解析备份文件，返回 { years: {y: data}, summary } 或抛错 */
export function parseBackup(obj) {
  if (!obj || typeof obj !== 'object') throw new Error('不是有效的 JSON 对象');
  let years = obj.years;
  // 兼容只导出单个年度 {companies, events}
  if (!years && (obj.companies || obj.events)) years = { [year]: obj };
  if (!years || typeof years !== 'object') throw new Error('未找到年度数据（years 字段）');
  const out = {};
  for (const [y, d] of Object.entries(years)) {
    const yn = Number(y);
    if (!Number.isInteger(yn) || yn < 2000 || yn > 2100) continue;
    out[yn] = normData(d);
  }
  if (!Object.keys(out).length) throw new Error('备份中没有可识别的年度');
  return out;
}

/**
 * mode: 'replace' 用备份覆盖同年度；'merge' 按 id 合并（备份优先）
 */
export function importYears(parsed, mode = 'merge') {
  for (const [y, incoming] of Object.entries(parsed)) {
    const yn = Number(y);
    addYear(yn);
    let next = incoming;
    if (mode === 'merge') {
      const cur = yn === year ? data : normData(readJSON(dataKey(yn), emptyData()));
      const byId = (arr, add) => {
        const m = new Map(arr.map((x) => [x.id, x]));
        add.forEach((x) => m.set(x.id, x));
        return [...m.values()];
      };
      next = { companies: byId(cur.companies, incoming.companies), events: byId(cur.events, incoming.events) };
    }
    localStorage.setItem(dataKey(yn), JSON.stringify(normData(next)));
  }
  data = normData(readJSON(dataKey(year), emptyData()));
  undoSnapshot = null;
  lastSaved = new Date();
  emit({ imported: true });
}
