/**
 * 推送事件监听 + 深链路由（批C C3，方案v2 §3.5 rider）
 *
 * 三场景（对齐 client-app 批B 同款语义）：
 *   - 前台：setNotificationHandler 展示 alert（iOS 前台默认不弹）
 *   - 点击（前台/后台）：addNotificationResponseReceivedListener → routeByPushData
 *   - 冷启动：getLastNotificationResponseAsync → routeByPushData（root 挂载后一次）
 *
 * 深链映射（对齐 notification.ts deriveLink mock link 语义，勿丢钱包深链）：
 *   data.taskId → /(main)/tasks
 *   data.orderId → 先查任务归属：active task 含该 orderId → /(main)/tasks；
 *                  查无/查询失败 → /order/:id（历史详情）
 *   data.category=WALLET / data.withdrawId / data.settlementId → /(main)/earnings
 *   无 data/未匹配 → /notifications（通知页兜底，不报错）
 */
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import type { EventSubscription } from 'expo-modules-core';

// D8 批4（R-P3-8）：推送 data 服务端字符串不可信，orderId 拼路由前过白名单。
// P3-3：正则唯一定义点在 utils/safe-deep-link.ts（本处 import 复用，防双源漂移）
import { SAFE_ID_PATTERN } from '../utils/safe-deep-link';
import { taskApi } from './task';

type PushData = Record<string, unknown>;

// 前台 iOS 默认静默：显式声明弹 banner + 响铃（Android 通道通知由系统管理）
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function routeByPushData(data: PushData | null | undefined): void {
  const d = data ?? {};
  const orderId = typeof d.orderId === 'string' ? d.orderId : undefined;
  const taskId = typeof d.taskId === 'string' ? d.taskId : undefined;
  const isWallet =
    d.category === 'WALLET' ||
    typeof d.withdrawId === 'string' ||
    typeof d.settlementId === 'string';

  if (isWallet) {
    // WALLET 深链不丢：→ earnings（订单/任务 id 不存在于钱包语义）
    router.push('/(main)/earnings');
  } else if (taskId) {
    // RIDER_TASK 事件 data 双键 { taskId, orderId }——任务分配/失败优先进任务列表
    router.push('/(main)/tasks');
  } else if (orderId && SAFE_ID_PATTERN.test(orderId)) {
    // 模拟器代验发现收口（20261125，a 案拍板）：先查任务归属——进行中单打
    // /order/:id 必 404（该路由是历史详情语义）。命中 active 任务 → /tasks；
    // 查无/查询失败（弱网）→ 落 /order/:id 历史详情（现状行为，不加新故障模式）。
    void routeByOrderId(orderId);
  } else {
    // 无 data/未匹配兜底进通知页（方案 v2 §3.5：不报错）
    router.push('/notifications');
  }
}

/**
 * orderId 深链归属判定（a 案）：复用 getLists 现有三端点（tasks/my-tasks），零新端点。
 * 任一 active 任务（大厅/取货/配送）含该 orderId → 跳任务列表；否则落历史详情。
 */
async function routeByOrderId(orderId: string): Promise<void> {
  try {
    const lists = await taskApi.getLists();
    const isActive =
      lists.available.some((t) => t.orderId === orderId) ||
      lists.pickups.some((t) => t.orderId === orderId) ||
      lists.deliveries.some((t) => t.orderId === orderId);
    router.push(isActive ? '/(main)/tasks' : `/order/${orderId}`);
  } catch {
    router.push(`/order/${orderId}`);
  }
}

export { routeByPushData };

function extractData(response: Notifications.NotificationResponse): PushData | null {
  return response.notification.request.content.data as PushData | null;
}

/**
 * root 挂载订阅（app/_layout.tsx 调用一次；app 生命周期内 root 不卸载）。
 * 内部 useEffect 自带 cleanup 解注 listener（冷启动查询是一次性 Promise 无需解注）。
 */
export function usePushDeepLink(): void {
  useEffect(() => {
    // web 守卫：getLastNotificationResponseAsync 无 web 实现，调用即抛
    // UnavailabilityError（expo-modules stub）。web 无推送，深链整体跳过。
    if (Platform.OS === 'web') return;

    // 冷启动：点推送图标拉起 app（JS 重新执行），initial response 落在 root 挂载前
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) routeByPushData(extractData(response));
    });

    const subscription: EventSubscription = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        routeByPushData(extractData(response));
      },
    );
    return () => subscription.remove();
  }, []);
}

/** 平台守卫提示：web 无推送（push-token.ts 已跳过注册），listener 注册无害保留 */
export function isPushSupported(): boolean {
  return Platform.OS !== 'web';
}
