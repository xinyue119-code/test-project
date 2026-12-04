// 选考阶段、日程类型、行业预设
export const STAGES = [
  { key: 'none',  label: '未投递',    tone: 'muted' },
  { key: 'es',    label: 'ES已提交',  tone: 'ink' },
  { key: 'web',   label: 'WEB测试',   tone: 'ink' },
  { key: 'i1',    label: '一面',      tone: 'amber' },
  { key: 'i2',    label: '二面',      tone: 'amber' },
  { key: 'final', label: '最终面试',  tone: 'amber' },
  { key: 'offer', label: '内定',      tone: 'green' },
  { key: 'out',   label: '落选/辞退', tone: 'red' },
];

export const STAGE_INDEX = Object.fromEntries(STAGES.map((s, i) => [s.key, i]));
export const stageOf = (key) => STAGES[STAGE_INDEX[key] ?? 0];

/** 进行中：已投递且未结束 */
export const ACTIVE_STAGES = new Set(['es', 'web', 'i1', 'i2', 'final']);
/** 漏斗用的“前进”阶段（不含落选） */
export const FUNNEL_STAGES = STAGES.slice(1, 7);

export const EVENT_TYPES = {
  deadline:  { label: 'ES締切',     short: '締切' },
  seminar:   { label: '企业说明会', short: '说明会' },
  test:      { label: 'WEB测试/笔试', short: '笔试' },
  interview: { label: '面试',       short: '面试' },
  other:     { label: '其他',       short: '其他' },
};
export const EVENT_TYPE_KEYS = Object.keys(EVENT_TYPES);

export const INDUSTRY_PRESETS = [
  '酒店', '金融', '财务/会计', '商社', '咨询', 'IT/互联网', '制造', '广告/媒体',
  '航空/旅游', '不动产', '物流', '零售/消费品', '公务/团体',
];

export const PRIORITIES = [
  { key: 'A', label: 'A 第一志望' },
  { key: 'B', label: 'B 志望' },
  { key: 'C', label: 'C 练手/保底' },
];
