/**
 * formatTimelineTime locale 分支单测（工程门禁批 P3，D7）
 *
 * node 纯函数测试；用本地时区构造 Date 再传 ISO，
 * 断言只锁「日/月序 + 月名 + 时间」形态，不锁时区。
 */
import { formatTimelineTime } from '../timeline';

// 固定 2026 年 5 月 12 日 10:30 本地时间
const TS = new Date(2026, 4, 12, 10, 30).toISOString();

describe('formatTimelineTime', () => {
  it('pt：日-月序 + 小写葡语月缩写（D3）', () => {
    expect(formatTimelineTime(TS, 'pt')).toBe('12 mai · 10:30');
  });

  it('zh：不回归（月日 + 中文序）', () => {
    expect(formatTimelineTime(TS, 'zh')).toBe('5月12日 · 10:30');
  });

  it('en：不回归（月名 日 · 时间）', () => {
    expect(formatTimelineTime(TS, 'en')).toBe('May 12 · 10:30');
  });

  it('tet：沿用英文月名（不回归）', () => {
    expect(formatTimelineTime(TS, 'tet')).toBe('May 12 · 10:30');
  });

  it('空/非法时间戳返空串', () => {
    expect(formatTimelineTime(null, 'pt')).toBe('');
    expect(formatTimelineTime(undefined, 'pt')).toBe('');
    expect(formatTimelineTime('not-a-date', 'pt')).toBe('');
  });
});
