// 阶段分布统计（Chart.js，全局 window.Chart）
import { STAGES, FUNNEL_STAGES, STAGE_INDEX } from './constants.js';
import { esc } from './utils.js';

const INK = '#252219';
const TONE = { muted: '#B9B1A7', ink: '#6E675C', amber: '#B7791F', green: '#3E6B4F', red: '#A3432F' };
let funnelChart, distChart;

export function funnelData(companies) {
  const reached = FUNNEL_STAGES.map((s) => {
    const idx = STAGE_INDEX[s.key];
    return companies.filter((c) => (c.maxStage || 0) >= idx).length;
  });
  const conv = reached.map((n, i) => (i === 0 ? null : reached[i - 1] ? Math.round((n / reached[i - 1]) * 100) : 0));
  const dist = STAGES.map((s) => companies.filter((c) => c.stage === s.key).length);
  return { reached, conv, dist };
}

export function renderStats(summaryEl, tableEl, companies, { charts = true } = {}) {
  const { reached, conv, dist } = funnelData(companies);
  const applied = reached[0];
  const rate = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '—');
  const interviews = reached[2]; // 一面
  summaryEl.innerHTML = `
    <span>ES→一面 <b class="mono">${rate(interviews, applied)}</b></span>
    <span>一面→内定 <b class="mono">${rate(reached[5], interviews)}</b></span>
    <span>投递→内定 <b class="mono">${rate(reached[5], applied)}</b></span>`;

  // 表格视图（无障碍 / 精确数字）
  tableEl.innerHTML = `<table class="mini-table">
    <thead><tr><th>阶段</th><th>累计到达</th><th>环比转化</th><th>当前停留</th></tr></thead>
    <tbody>${STAGES.map((s, i) => {
      const fi = FUNNEL_STAGES.findIndex((x) => x.key === s.key);
      return `<tr><td>${esc(s.label)}</td>
        <td class="mono">${fi >= 0 ? reached[fi] : '—'}</td>
        <td class="mono">${fi > 0 ? conv[fi] + '%' : '—'}</td>
        <td class="mono">${dist[i]}</td></tr>`;
    }).join('')}</tbody></table>`;

  if (!charts || !window.Chart) return;
  const Chart = window.Chart;
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.color = 'rgba(37,34,25,.62)';
  Chart.defaults.font.size = 11;

  const grid = { color: 'rgba(37,34,25,.08)', drawTicks: false };
  const tooltip = {
    backgroundColor: INK, titleColor: '#EFEBE6', bodyColor: '#EFEBE6', padding: 8, cornerRadius: 6,
    displayColors: false, titleFont: { weight: '600' },
  };

  // 漏斗：累计到达（单系列，墨色）
  const fCfg = {
    type: 'bar',
    data: {
      labels: FUNNEL_STAGES.map((s) => s.label),
      datasets: [{
        data: reached,
        backgroundColor: FUNNEL_STAGES.map((s) => (s.key === 'offer' ? TONE.green : 'rgba(37,34,25,.78)')),
        borderRadius: 4, borderSkipped: 'start', barPercentage: 0.7, categoryPercentage: 0.9,
      }],
    },
    options: {
      indexAxis: 'y', maintainAspectRatio: false, animation: { duration: 250 },
      layout: { padding: { right: 56 } },
      plugins: {
        legend: { display: false },
        tooltip: { ...tooltip, callbacks: {
          label: (ctx) => `累计到达 ${ctx.raw} 家${ctx.dataIndex ? `（环比 ${conv[ctx.dataIndex]}%）` : ''}`,
        } },
      },
      scales: {
        x: { beginAtZero: true, grid, border: { display: false }, ticks: { precision: 0, padding: 6 } },
        y: { grid: { display: false }, border: { display: false } },
      },
    },
    plugins: [{
      id: 'convLabels',
      afterDatasetsDraw(chart) {
        const { ctx } = chart;
        const meta = chart.getDatasetMeta(0);
        ctx.save();
        ctx.font = '11px "SF Mono", ui-monospace, Menlo, Consolas, monospace';
        ctx.fillStyle = INK;
        ctx.textBaseline = 'middle';
        meta.data.forEach((bar, i) => {
          const txt = i === 0 ? `${reached[i]}` : `${reached[i]} · ${conv[i]}%`;
          ctx.fillText(txt, bar.x + 6, bar.y);
        });
        ctx.restore();
      },
    }],
  };

  // 当前分布：按阶段语义着色（状态色带文字标签，不只靠颜色）
  const dCfg = {
    type: 'bar',
    data: {
      labels: STAGES.map((s) => s.label),
      datasets: [{
        data: dist,
        backgroundColor: STAGES.map((s) => TONE[s.tone]),
        borderRadius: 4, borderSkipped: 'start', barPercentage: 0.66,
      }],
    },
    options: {
      maintainAspectRatio: false, animation: { duration: 250 },
      plugins: { legend: { display: false }, tooltip: { ...tooltip, callbacks: { label: (ctx) => `当前 ${ctx.raw} 家` } } },
      scales: {
        y: { beginAtZero: true, grid, border: { display: false }, ticks: { precision: 0, padding: 6 } },
        x: { grid: { display: false }, border: { display: false }, ticks: { maxRotation: 0, autoSkip: false } },
      },
    },
  };

  const fc = document.getElementById('funnelChart');
  const dc = document.getElementById('distChart');
  funnelChart?.destroy();
  distChart?.destroy();
  funnelChart = new Chart(fc, fCfg);
  distChart = new Chart(dc, dCfg);
}
