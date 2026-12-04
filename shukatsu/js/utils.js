// 通用工具：日期、DOM、转义
export const pad = (n) => String(n).padStart(2, '0');

/** Date -> 'YYYY-MM-DD'（本地时区） */
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** 'YYYY-MM-DD' -> 本地 Date（00:00） */
export function parseYmd(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export const todayStr = () => ymd(new Date());

export function addDays(dateOrStr, n) {
  const d = typeof dateOrStr === 'string' ? parseYmd(dateOrStr) : new Date(dateOrStr);
  d.setDate(d.getDate() + n);
  return d;
}

/** a - b 的天数差（按日历日计算，不受夏令时影响） */
export function diffDays(a, b) {
  const pa = parseYmd(a), pb = parseYmd(b);
  return Math.round(
    (Date.UTC(pa.getFullYear(), pa.getMonth(), pa.getDate()) -
      Date.UTC(pb.getFullYear(), pb.getMonth(), pb.getDate())) / 86400000
  );
}

export const WEEK_JA = ['日', '月', '火', '水', '木', '金', '土'];

export function weekdayJa(s) {
  return WEEK_JA[parseYmd(s).getDay()];
}

/** 'MM/DD' */
export function fmtMD(s) {
  if (!s) return '';
  const d = parseYmd(s);
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
}

/** 本周（周一 ~ 周日）起止 */
export function weekRange(baseStr = todayStr()) {
  const d = parseYmd(baseStr);
  const offset = (d.getDay() + 6) % 7; // 周一=0
  const start = addDays(d, -offset);
  return [ymd(start), ymd(addDays(start, 6))];
}

/** 倒计时文案：D-3 / D-DAY / D+2 */
export function countdown(dateStr, base = todayStr()) {
  const n = diffDays(dateStr, base);
  if (n === 0) return 'D-DAY';
  return n > 0 ? `D-${n}` : `D+${-n}`;
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

/** 只允许 http(s) 链接，防止 javascript: 等协议 */
export function safeUrl(u) {
  const s = String(u || '').trim();
  if (!s) return '';
  const withProto = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`;
  try {
    const url = new URL(withProto);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

export function hostOf(u) {
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; }
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function debounce(fn, ms = 150) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 非安全上下文的兜底
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

export function download(filename, blobOrText, type = 'application/json') {
  const blob = blobOrText instanceof Blob ? blobOrText : new Blob([blobOrText], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function stamp() {
  const d = new Date();
  return `${ymd(d).replace(/-/g, '')}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}
