import type { Order } from '@/types';

/**
 * 订单金额小计反推（复用批次 20261129：原 [id].tsx / tracking.tsx 两份内联实现收口）。
 *
 * 反推公式：subtotal = totalPrice + discount - deliveryFee（Math.max(0) 防负——
 * 运费 > 商品小计的异常数据显示 0 而非负数）。
 *
 * ⚠️ 反推隐含假设 = 契约只有 商品/折扣/运费 三项；后端若加平台费/小费等第四项，
 * 此处会静默把它算进 Subtotal——届时须改用后端显式 subtotal 字段
 * （原审查小改进 20261117 两页互锁注释，随收口移到本单源）。
 */
export function deriveSubtotal(
  order: Pick<Order, 'totalPrice' | 'discountAmount' | 'deliveryFee'>,
): number {
  return Math.max(0, order.totalPrice + (order.discountAmount ?? 0) - (order.deliveryFee ?? 0));
}
