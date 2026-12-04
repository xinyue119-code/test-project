// 示例数据：日期相对今天生成，便于第一次打开时直观体验
import { ymd, addDays, uid } from './utils.js';

export function buildSample() {
  const d = (n) => ymd(addDays(new Date(), n));
  const C = (o) => ({ id: uid(), priority: 'B', role: '', mypageUrl: '', loginId: '', filePath: '', memo: '', ...o });
  const companies = [
    C({ name: '帝都ホテルズ', industry: '酒店', role: '总合职 / 前台・企划', stage: 'i1', maxStage: 3, priority: 'A',
        mypageUrl: 'https://example.com/mypage/teito', loginId: 'mail 登录 (gmail)', filePath: '~/就活/ES/帝都ホテルズ_ES_v3.docx' }),
    C({ name: '青葉銀行', industry: '金融', role: '总合职（法人营业）', stage: 'web', maxStage: 2, priority: 'A',
        mypageUrl: 'https://example.com/mypage/aoba', loginId: 'ID: AB-27-0412', filePath: '~/就活/ES/青葉銀行.pdf' }),
    C({ name: '東和監査法人', industry: '财务/会计', role: '财务咨询 / Assurance', stage: 'es', maxStage: 1,
        mypageUrl: 'https://example.com/mypage/towa', filePath: '~/就活/ES/東和_ES.docx' }),
    C({ name: '湊商事', industry: '商社', role: '经理・财务', stage: 'final', maxStage: 5, priority: 'A',
        mypageUrl: 'https://example.com/mypage/minato', loginId: 'ID: 27M-00318' }),
    C({ name: '北辰リゾート', industry: '酒店', role: '酒店运营', stage: 'offer', maxStage: 6, priority: 'C',
        memo: '内定承诺期限：下月月底' }),
    C({ name: '三ツ星証券', industry: '金融', role: 'Global Markets', stage: 'out', maxStage: 3, priority: 'B',
        memo: '一面落选，复盘：业界研究不够深' }),
    C({ name: '晴海コンサルティング', industry: '咨询', role: 'Business Analyst', stage: 'none', maxStage: 0, priority: 'B',
        mypageUrl: 'https://example.com/mypage/harumi' }),
  ];
  const [teito, aoba, towa, minato, hokushin, , harumi] = companies;
  const E = (o) => ({ id: uid(), time: '', location: '', note: '', done: false, ...o });
  const events = [
    E({ date: d(-2), type: 'deadline', title: 'ES 提交（二次募集）', companyId: harumi.id }),
    E({ date: d(0), time: '15:00', type: 'interview', title: '一面（Zoom）', companyId: teito.id, location: 'https://zoom.us/' }),
    E({ date: d(1), time: '23:59', type: 'test', title: 'SPI 受检截止', companyId: aoba.id }),
    E({ date: d(2), time: '12:00', type: 'deadline', title: 'ES 締切', companyId: towa.id }),
    E({ date: d(4), time: '10:00', type: 'seminar', title: '会社説明会（線上）', companyId: harumi.id }),
    E({ date: d(6), time: '14:00', type: 'interview', title: '最终面试（本社）', companyId: minato.id, location: '丸の内本社 12F' }),
    E({ date: d(9), time: '18:00', type: 'seminar', title: 'OB/OG 座谈会', companyId: aoba.id }),
    E({ date: d(12), type: 'deadline', title: '内定承诺书回复', companyId: hokushin.id }),
    E({ date: d(-5), time: '13:00', type: 'test', title: 'WEB测试（玉手箱）', companyId: teito.id, done: true }),
    E({ date: d(20), type: 'other', title: '自我分析・ES 素材整理' }),
  ];
  return { companies, events };
}
