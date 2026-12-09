// 日本祝日（国民の祝日）计算 —— 适用 2000~2099，含振替休日与国民の休日
import { ymd, addDays } from './utils.js';

const cache = new Map();

/** 第 n 个星期 w（0=日）的日期 */
function nthWeekday(y, m, n, w) {
  const first = new Date(y, m - 1, 1).getDay();
  return 1 + ((w - first + 7) % 7) + (n - 1) * 7;
}

const vernal = (y) => Math.floor(20.8431 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
const autumnal = (y) => Math.floor(23.2488 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));

function base(y) {
  const list = [];
  const add = (m, d, name) => list.push([ymd(new Date(y, m - 1, d)), name]);

  add(1, 1, '元日');
  add(1, nthWeekday(y, 1, 2, 1), '成人の日');
  add(2, 11, '建国記念の日');
  if (y >= 2020) add(2, 23, '天皇誕生日');
  else if (y <= 2018) add(12, 23, '天皇誕生日');
  add(3, vernal(y), '春分の日');
  add(4, 29, '昭和の日');
  add(5, 3, '憲法記念日');
  add(5, 4, 'みどりの日');
  add(5, 5, 'こどもの日');

  // 2020/2021 东京奥运特例
  if (y === 2020) {
    add(7, 23, '海の日'); add(7, 24, 'スポーツの日'); add(8, 10, '山の日');
  } else if (y === 2021) {
    add(7, 22, '海の日'); add(7, 23, 'スポーツの日'); add(8, 8, '山の日');
  } else {
    add(7, nthWeekday(y, 7, 3, 1), '海の日');
    if (y >= 2016) add(8, 11, '山の日');
    add(10, nthWeekday(y, 10, 2, 1), y >= 2020 ? 'スポーツの日' : '体育の日');
  }
  add(9, nthWeekday(y, 9, 3, 1), '敬老の日');
  add(9, autumnal(y), '秋分の日');
  add(11, 3, '文化の日');
  add(11, 23, '勤労感謝の日');
  if (y === 2019) { add(5, 1, '即位の日'); add(10, 22, '即位礼正殿の儀'); }
  return new Map(list);
}

/** 返回 Map<'YYYY-MM-DD', 名称> */
export function holidaysOf(y) {
  if (cache.has(y)) return cache.get(y);
  const map = base(y);

  // 国民の休日：夹在两个祝日之间的平日
  const keys = [...map.keys()].sort();
  for (const k of keys) {
    const next = ymd(addDays(k, 2));
    const mid = ymd(addDays(k, 1));
    if (map.has(next) && !map.has(mid) && addDays(mid, 0).getDay() !== 0) {
      map.set(mid, '国民の休日');
    }
  }

  // 振替休日：祝日落在周日 → 之后第一个非祝日
  for (const k of [...map.keys()].sort()) {
    const d = addDays(k, 0);
    if (d.getDay() === 0) {
      let n = addDays(d, 1);
      while (map.has(ymd(n))) n = addDays(n, 1);
      map.set(ymd(n), '振替休日');
    }
  }

  cache.set(y, map);
  return map;
}

export function holidayName(dateStr) {
  const y = Number(dateStr.slice(0, 4));
  return holidaysOf(y).get(dateStr) || '';
}
