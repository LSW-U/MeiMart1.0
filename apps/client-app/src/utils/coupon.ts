import type { TFunction } from 'i18next';
import { formatPrice } from '@/utils/format';
import type { ClientCoupon } from '@/services/promotion';

// Why: 券折扣展示文案统一。checkout 选券 Modal + CouponCard 共用，避免两处各写一遍
//      （checkout 本地 copy 在 abdf964，抽到 util 消除重复 - 折扣 UI 统一方案 §5 D3-3）。

/**
 * 按 ClientCoupon.type 算可读折扣描述。
 * Why: PERCENTAGE/FIXED_AMOUNT 的数字+符号是格式化非文案；但 `OFF` 是英文单词，
 *      属文案（模块方案 D5 拍板：OFF 走翻译）。FREE_DELIVERY 同理走 i18n。
 */
export function formatCouponValue(
  coupon: Pick<ClientCoupon, 'type' | 'value'>,
  t: TFunction,
): string {
  switch (coupon.type) {
    case 'PERCENTAGE':
      return `${coupon.value}% ${t('coupons.off', { defaultValue: 'OFF' })}`;
    case 'FIXED_AMOUNT':
      // Why: 批2 手拼清零（M3）——原 `-$${coupon.value}` 裸拼无千分位/无位数规整；
      //      sign 档 + 负值入参（rider 版语义）产出 `-$5.00`，与原展示一致。
      return formatPrice(-coupon.value, 'USD', 2, { sign: true });
    case 'FREE_DELIVERY':
      return t('checkout.coupon.freeDelivery', { defaultValue: 'FREE DELIVERY' });
    default:
      return '';
  }
}

/**
 * PERCENTAGE 券本单预计节省（模块方案 B7：min(value%×amount, cap)，最终以 preview 为准）。
 * Why: 原 CouponPicker 私有实现收口（复用批次 20261129）——utils/coupon 是券工具
 *      单源收口文件（见文件头），节省预估理应同源。
 */
export function estimateSaving(
  coupon: Pick<ClientCoupon, 'type' | 'value' | 'maxDiscountAmount'>,
  orderAmount: number,
): number {
  switch (coupon.type) {
    case 'PERCENTAGE':
      return Math.min((coupon.value / 100) * orderAmount, coupon.maxDiscountAmount ?? Infinity);
    case 'FIXED_AMOUNT':
      return coupon.value;
    case 'FREE_DELIVERY':
      return 0; // 运费未知，不预估（meta 只显示剩余天数）
    default:
      return 0;
  }
}

/**
 * 券剩余天数 chip 三档（模块方案 D2 / 决策 4A）：>3 天 positive、≤3 天 warning、
 * 今天内到期「今天到期」；used/expired 由状态章表达，不算天数。
 * Math.ceil 口径：剩 12h → 1（还有今天可算），今天 0 点后已过 → ≤0，券已过期。
 * 返回 0 表示「今天内到期」（endAt 在今天剩余时间内），<0 已过期。
 * Why: 原 CouponCard 导出、CouponPicker 跨组件 import 的错位依赖收口（复用批次 20261129）。
 */
export function couponDaysLeft(endAt: string): number {
  return Math.ceil((new Date(endAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000));
}
