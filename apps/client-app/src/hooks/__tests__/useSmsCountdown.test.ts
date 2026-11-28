import { renderHook, act } from '@testing-library/react-native';
import { useSmsCountdown } from '../useSmsCountdown';

describe('useSmsCountdown', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('初始 counter=0', () => {
    const { result } = renderHook(() => useSmsCountdown());
    expect(result.current.counter).toBe(0);
  });
  it('start 后 60 递减到 0 并停住', () => {
    const { result } = renderHook(() => useSmsCountdown());
    act(() => result.current.start());
    expect(result.current.counter).toBe(60);
    // Why: 每次 setTimeout 闭包读的是当次渲染的 counter（递减 effect 依赖重挂），
    //   一次大步进只触发一个 tick——逐秒推进才走完 60 步（RNTL fake timers 先例）
    for (let i = 0; i < 60; i++) act(() => jest.advanceTimersByTime(1_000));
    expect(result.current.counter).toBe(0);
    act(() => jest.advanceTimersByTime(5_000));
    expect(result.current.counter).toBe(0); // 到底后不再递减
  });
  it('自定义秒数', () => {
    const { result } = renderHook(() => useSmsCountdown(5));
    act(() => result.current.start());
    expect(result.current.counter).toBe(5);
  });
});
