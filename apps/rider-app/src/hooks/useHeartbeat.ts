import { useEffect } from 'react';

import { ApiError } from '../services/api';
import { riderApi } from '@/src/services/user';

/**
 * 骑手在线时调 /rider/heartbeat 续期。
 * 后端用 Redis `rider:online:{riderId}` SETEX 60s 维护在线状态，
 * 必须在 60s 内续期，否则会被判离线 → 影响派单。
 *
 * S5: 用递归 setTimeout 替代 setInterval —— 成功 50s 再发，失败 5s 快重试。
 * 东帝汶弱网是常态，一次抖动失败若等满 50s 会越过 Redis 60s TTL 误判离线，
 * 反向风险（误离线丢派单收入）远大于重试开销。
 */
export function useHeartbeat(isOnline: boolean): void {
  useEffect(() => {
    if (!isOnline) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    const tick = () => {
      riderApi
        .heartbeat()
        .then(() => {
          if (!cancelled) timer = setTimeout(tick, 50_000);
        })
        .catch((e) => {
          // 20261126 心跳 401 死循环修复：401 = token 失效（refresh 出口由 api-core
          // unauthorizeOnMissingRefresh 接管：无 refreshToken 时直接 onUnauthorized→forceLogout，
          // 有则单飞 refresh 后重放）。此处停摆不再 5s 重试——401 重试无意义，只会刷屏空转。
          // 网络错/5xx 照旧快重试（S5 弱网语义保留）。
          if (e instanceof ApiError && e.status === 401) {
            if (__DEV__) console.warn('[heartbeat] 401, stop (auth handled by api-core)');
            return;
          }
          console.warn('[heartbeat] failed, retry in 5s:', e);
          if (!cancelled) timer = setTimeout(tick, 5_000);
        });
    };

    // C12（R-P2-12）：isOnline 变 true 立即 tick 一次——原固定先等 50s，抖动重挂 effect
    //   会把 Redis 60s TTL 消耗到临界（50s+50s 窗口内两次失败即误判离线丢派单）。
    //   立拍不改变成功 50s / 失败 5s 快重试节奏（S5 优点保留）。
    tick();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [isOnline]);
}
