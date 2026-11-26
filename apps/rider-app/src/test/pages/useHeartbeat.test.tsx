/**
 * @jest-environment jsdom
 */
/**
 * useHeartbeat 单测（20261126 心跳 401 死循环修复，放 src/test/pages/——hooks 测试需
 * web project jsdom，memory rider-app-hooks-test-env-blockers；app/ 禁放测试 memory
 * rider-test-file-not-in-app-dir，src/hooks/ 不在 web project testMatch 白名单）。
 *
 * 断言两分支：
 *   - 401 ApiError → 不再 5s 重试（timer 不再续，warn 只 1 次「401, stop」）
 *   - 网络错（非 ApiError / 非 401）→ 保留 S5 弱网语义：5s 后重试（fake timers 推进）
 */
import { act, renderHook } from '@testing-library/react';

import { ApiError } from '../../../src/services/api';
import { riderApi } from '../../../src/services/user';
import { useHeartbeat } from '../../../src/hooks/useHeartbeat';

jest.mock('../../../src/services/user', () => ({
  riderApi: { heartbeat: jest.fn() },
}));

const mockHeartbeat = riderApi.heartbeat as jest.Mock;

describe('useHeartbeat（401 停摆 + 弱网重试）', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockHeartbeat.mockReset();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('401 ApiError：停摆不再重试（首个失败后无第二次调用）', async () => {
    mockHeartbeat.mockRejectedValueOnce(new ApiError(401, 'E-AUTH-002', 'auth required'));
    const { unmount } = renderHook(() => useHeartbeat(true));
    await act(async () => {}); // flush 首次 tick rejection
    expect(mockHeartbeat).toHaveBeenCalledTimes(1);
    // 推进远超 5s：401 分支不设 timer，无第二次调用
    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });
    expect(mockHeartbeat).toHaveBeenCalledTimes(1);
    unmount();
  });

  it('网络错（非 ApiError）：保留 5s 快重试（S5 弱网语义）', async () => {
    // mockReset 后实现为 undefined 返回 undefined——必须显式 once 链（rejectedValueOnce
    // 消费完落回 undefined，第二个 advanceTimers 周期再 tick 时 heartbeat() 返回 undefined 炸 .then）
    mockHeartbeat.mockRejectedValue(new Error('Network request failed'));
    renderHook(() => useHeartbeat(true));
    await act(async () => {});
    expect(mockHeartbeat).toHaveBeenCalledTimes(1);
    // 第二次成功 → 转 50s 慢节奏
    mockHeartbeat.mockResolvedValueOnce({ renewed: true });
    mockHeartbeat.mockResolvedValue({ renewed: true });
    await act(async () => {
      jest.advanceTimersByTime(5_000);
    });
    expect(mockHeartbeat).toHaveBeenCalledTimes(2);
    await act(async () => {
      jest.advanceTimersByTime(10_000);
    });
    expect(mockHeartbeat).toHaveBeenCalledTimes(2); // 未到 50s 不再发
    await act(async () => {
      jest.advanceTimersByTime(45_000);
    });
    expect(mockHeartbeat).toHaveBeenCalledTimes(3);
  });

  it('非 401 ApiError（如 500）：仍走 5s 重试（服务端瞬断不是凭证问题）', async () => {
    mockHeartbeat.mockRejectedValueOnce(new ApiError(500, 'E-SYS-000', 'boom'));
    renderHook(() => useHeartbeat(true));
    await act(async () => {});
    expect(mockHeartbeat).toHaveBeenCalledTimes(1);
    mockHeartbeat.mockResolvedValue({ renewed: true });
    await act(async () => {
      jest.advanceTimersByTime(5_000);
    });
    expect(mockHeartbeat).toHaveBeenCalledTimes(2);
  });
});
