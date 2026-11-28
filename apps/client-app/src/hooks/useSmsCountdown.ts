import { useEffect, useState } from 'react';

/**
 * 短信验证码 60s 倒计时（复用批次 20261129：原 login-sms / register /
 * reset-password 三页逐字重复的 counter state + setTimeout 递减 effect 收口）。
 *
 * 用法：`const { counter, start } = useSmsCountdown();` 发码成功回调里 `start()`。
 * counter > 0 期间按钮禁用 + 显示 `${counter}s`；卸载自动清理定时器。
 */
export function useSmsCountdown(seconds = 60) {
  const [counter, setCounter] = useState(0);

  useEffect(() => {
    if (counter <= 0) return;
    const timer = setTimeout(() => setCounter(counter - 1), 1000);
    return () => clearTimeout(timer);
  }, [counter]);

  return { counter, start: () => setCounter(seconds) };
}
