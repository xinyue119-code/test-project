// 由原始数据推导出的视图数据（纯函数）
import { diffDays, todayStr, weekRange } from './utils.js';
import { ACTIVE_STAGES, STAGE_INDEX } from './constants.js';

const TYPE_RANK = { deadline: 0, test: 1, interview: 2, seminar: 3, other: 4 };

/** 'overdue' | 'soon' | 'active' | 'done' */
export function eventStatus(e, today = todayStr()) {
  if (e.done) return 'done';
  const n = diffDays(e.date, today);
  if (n < 0) return 'overdue';
  if (n <= 3) return 'soon';
  return 'active';
}

export const STATUS_LABEL = { overdue: '已逾期', soon: '3天内到期', active: '进行中', done: '已完成' };
const STATUS_RANK = { overdue: 0, soon: 1, active: 2, done: 3 };

/** 按紧迫度：状态 → 日期 → 时间（全天视为当日 24:00）→ 类型 */
export function byUrgency(today = todayStr()) {
  return (a, b) =>
    STATUS_RANK[eventStatus(a, today)] - STATUS_RANK[eventStatus(b, today)] ||
    a.date.localeCompare(b.date) ||
    (a.time || '24:00').localeCompare(b.time || '24:00') ||
    TYPE_RANK[a.type] - TYPE_RANK[b.type];
}

export const byTime = (a, b) =>
  (a.time || '24:00').localeCompare(b.time || '24:00') || TYPE_RANK[a.type] - TYPE_RANK[b.type];

export function eventsByDate(events) {
  const m = new Map();
  for (const e of events) {
    if (!m.has(e.date)) m.set(e.date, []);
    m.get(e.date).push(e);
  }
  for (const list of m.values()) list.sort(byTime);
  return m;
}

/** 企业的下一节点：最早的未完成日程（含逾期） */
export function nextNodeMap(events) {
  const m = new Map();
  const sorted = events.filter((e) => !e.done && e.companyId)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '24:00').localeCompare(b.time || '24:00'));
  for (const e of sorted) if (!m.has(e.companyId)) m.set(e.companyId, e);
  return m;
}

export function kpis(data, today = todayStr()) {
  const { companies, events } = data;
  const applied = companies.filter((c) => (c.maxStage || 0) >= 1 || c.stage === 'out').length;
  const active = companies.filter((c) => ACTIVE_STAGES.has(c.stage)).length;
  const offers = companies.filter((c) => c.stage === 'offer').length;
  const [ws, we] = weekRange(today);
  const weekTodo = events.filter((e) => !e.done && e.date >= ws && e.date <= we).length;
  const overdue = events.filter((e) => !e.done && e.date < today).length;
  const interviewsAhead = companies.filter((c) => STAGE_INDEX[c.stage] >= 3 && STAGE_INDEX[c.stage] <= 5).length;
  return { total: companies.length, applied, active, offers, weekTodo, overdue, interviewsAhead, ws, we };
}
