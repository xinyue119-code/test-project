// 导出：多 Sheet Excel（SheetJS，全局 window.XLSX）
import { STAGES, STAGE_INDEX, EVENT_TYPES, FUNNEL_STAGES } from './constants.js';
import { nextNodeMap, eventStatus, STATUS_LABEL } from './derive.js';
import { funnelData } from './stats.js';
import { todayStr, stamp, weekdayJa } from './utils.js';
import { holidayName } from './holidays.js';

function sheet(rows, widths) {
  const ws = window.XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = widths.map((w) => ({ wch: w }));
  ws['!autofilter'] = { ref: window.XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(rows.length - 1, 0), c: widths.length - 1 } }) };
  ws['!freeze'] = { xSplit: 0, ySplit: 1 };
  return ws;
}

export function exportXlsx(data, year) {
  if (!window.XLSX) throw new Error('SheetJS 未加载（vendor/xlsx.full.min.js）');
  const X = window.XLSX;
  const today = todayStr();
  const nextMap = nextNodeMap(data.events);
  const cname = new Map(data.companies.map((c) => [c.id, c.name]));

  const companies = [...data.companies].sort((a, b) => STAGE_INDEX[a.stage] - STAGE_INDEX[b.stage] || a.name.localeCompare(b.name, 'ja'));
  const cRows = [[
    '企业名称', '行业', '岗位方向', '志望度', '选考阶段', '曾到达最高阶段',
    '下一节点日期', '下一节点时间', '下一节点内容', 'MyPage 链接', '登录ID备注', '简历/ES 文件路径', '备注', '更新时间',
  ]];
  for (const c of companies) {
    const e = nextMap.get(c.id);
    cRows.push([
      c.name, c.industry, c.role, c.priority, STAGES[STAGE_INDEX[c.stage]].label, STAGES[c.maxStage || 0].label,
      e ? e.date : '', e ? e.time : '', e ? `${EVENT_TYPES[e.type].label}：${e.title}` : '',
      c.mypageUrl, c.loginId, c.filePath, c.memo, (c.updatedAt || '').slice(0, 16).replace('T', ' '),
    ]);
  }

  const events = [...data.events].sort((a, b) => a.date.localeCompare(b.date) || (a.time || '24:00').localeCompare(b.time || '24:00'));
  const eRows = [['日期', '曜日', '时间', '类型', '企业', '内容', '地点/链接', '状态', '备注']];
  for (const e of events) {
    eRows.push([
      e.date, weekdayJa(e.date) + (holidayName(e.date) ? `（${holidayName(e.date)}）` : ''), e.time || '全天',
      EVENT_TYPES[e.type].label, cname.get(e.companyId) || '', e.title, e.location,
      STATUS_LABEL[eventStatus(e, today)], e.note,
    ]);
  }

  const { reached, conv, dist } = funnelData(data.companies);
  const sRows = [['阶段', '累计到达（家）', '环比转化率', '当前停留（家）']];
  STAGES.forEach((s, i) => {
    const fi = FUNNEL_STAGES.findIndex((x) => x.key === s.key);
    sRows.push([s.label, fi >= 0 ? reached[fi] : '', fi > 0 ? `${conv[fi]}%` : '', dist[i]]);
  });
  sRows.push([], ['导出时间', new Date().toLocaleString('ja-JP')], ['年度', String(year)]);

  const wb = X.utils.book_new();
  X.utils.book_append_sheet(wb, sheet(cRows, [20, 12, 22, 8, 12, 14, 12, 10, 28, 36, 20, 36, 30, 17]), '企业进度');
  X.utils.book_append_sheet(wb, sheet(eRows, [12, 10, 8, 14, 20, 28, 28, 10, 30]), '日程');
  X.utils.book_append_sheet(wb, sheet(sRows, [14, 16, 14, 16]), '阶段统计');
  X.writeFile(wb, `就活进度_${year}_${stamp()}.xlsx`, { compression: true });
}
