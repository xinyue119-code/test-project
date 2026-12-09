// 可选的浏览器到期提醒（需要用户手动开启并授权；仅在页面打开期间生效）
import { EVENT_TYPES } from './constants.js';
import { diffDays, todayStr, fmtMD } from './utils.js';

const KEY_ON = 'shukatsu.v1.notify';
const KEY_SENT = 'shukatsu.v1.notified';
let timer = null;
let getData = () => ({ events: [], companies: [] });

export const supported = () => 'Notification' in window;
export const isOn = () => supported() && localStorage.getItem(KEY_ON) === '1' && Notification.permission === 'granted';
export const permission = () => (supported() ? Notification.permission : 'unsupported');

export async function enable() {
  if (!supported()) return 'unsupported';
  let p = Notification.permission;
  if (p === 'default') p = await Notification.requestPermission();
  if (p === 'granted') {
    localStorage.setItem(KEY_ON, '1');
    start(getData);
    new Notification('就活工作台：提醒已开启', { body: '截止前 1 天和当天、面试前 2 小时会提醒你（需保持页面打开）。' });
  }
  return p;
}

export function disable() {
  localStorage.setItem(KEY_ON, '0');
  clearInterval(timer);
  timer = null;
}

function sentSet() {
  try { return new Set(JSON.parse(localStorage.getItem(KEY_SENT) || '[]')); } catch { return new Set(); }
}

export function check() {
  if (!isOn()) return;
  const { events, companies } = getData();
  const cname = new Map(companies.map((c) => [c.id, c.name]));
  const sent = sentSet();
  const today = todayStr();
  const now = new Date();
  for (const e of events) {
    if (e.done) continue;
    const n = diffDays(e.date, today);
    let tag = null;
    if (n === 1) tag = 'd1';
    else if (n === 0) {
      if (e.time) {
        const [h, m] = e.time.split(':').map(Number);
        const mins = h * 60 + m - (now.getHours() * 60 + now.getMinutes());
        tag = mins <= 120 && mins >= -10 ? 'h2' : 'd0';
      } else tag = 'd0';
    }
    if (!tag) continue;
    const key = `${e.id}:${e.date}:${tag}`;
    if (sent.has(key)) continue;
    sent.add(key);
    const when = n === 1 ? '明天' : '今天';
    const title = `${when}${e.time ? ' ' + e.time : ''}｜${EVENT_TYPES[e.type].label}`;
    const body = `${cname.get(e.companyId) ? cname.get(e.companyId) + ' · ' : ''}${e.title}（${fmtMD(e.date)}）`;
    try { new Notification(title, { body, tag: key }); } catch { /* 部分浏览器需 ServiceWorker */ }
  }
  localStorage.setItem(KEY_SENT, JSON.stringify([...sent].slice(-300)));
}

export function start(dataGetter) {
  getData = dataGetter;
  if (!isOn()) return;
  check();
  clearInterval(timer);
  timer = setInterval(check, 5 * 60 * 1000);
}
