/**
 * 业务数据类型定义（v0.3 Task 3.1）
 * 所有业务组件的 Props 类型从本文件导出
 */
import type { ComponentProps } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

// 原因：批1 A4 透传（裁决 B）——后端 I18nText 键集是 en/zh/id/pt/tet（5 语），
// 且 mock JSON 字面量是纯串；窄键集类型会拒收两者。
// 放宽为「纯串 | 任意串键 Record」与 i18n-core LocalizedText 对齐（pickLocalized 纯串直通）。
// ⚠️ 契约（审查 P2-2）：取值必须走 localize()/pickLocalized()（回退链 locale→en→zh→首值），
// 禁止下标直取（text['zh'] / Object.keys(text)）——键集不受类型约束，直取可能命中缺失键或 'id'。
export type LocalizableText = string | Record<string, string>;

export function toIconName(name: string): IconName {
  return name as IconName;
}

export interface Product {
  id: string;
  name: LocalizableText;
  price: number;
  originalPrice?: number;
  image: string;
  // Why: 批D D1 多图轮播 — 详情接口返回 images[]（列表接口无此字段），空数组时 UI 兜底 mainImage 单图
  images?: string[];
  category: string;
  rating?: number;
  salesCount?: number;
  description?: LocalizableText;
  // Why: 加购需要 SKU ID（后端 cart items 主键是 skuId），列表接口不返回，详情接口返回
  defaultSkuId?: string;
  // Why: §7 库存接入 — 可选，后端不返回时 undefined，UI 按无库存信息降级（绿点「有货」）
  stock?: number;
  // Why: B11 商品分类名（多语言，后端 DTO 补充），UI 消费待第二梯队分类页/商品列表
  categoryName?: LocalizableText | null;
  // Why: §9-5 badge 系统（NEW/TOP RATED/LOCAL 为模式 B 前端派生，resolveBadges 用）
  createdAt?: string;
  isLocal?: boolean;
  // Why: 批D D3 热销徽章切模式 A — 批B 聚合接口直出「同分类 ACTIVE salesCount Top3」，
  //      前端不再按 salesCount>500 猜测（resolveBadges 的 500 阈值已删）。字段缺失（契约未同步/
  //      列表接口未带）时不显示徽章，宁缺毋假。
  isCategoryTop3?: boolean;
  // Why: P3批1 临期标注（模式 A 后端直出）— catalog 单点派生（shelfLifeDays − createdAt 近似），
  //      前端只读不自行计算；字段缺失（契约未同步）时不显示徽章，宁缺毋假。
  isNearExpiry?: boolean;
  // Why: P3批2 冷链标识（模式 A 后端直出）— 分类 coldChain 后端派生，前端只读；
  //      字段缺失（契约未同步）时不显示标识，宁缺毋假。
  isColdChain?: boolean;
  // Why: 20261114 详情页规格选择器接真实 SKU — /detail 端点返回 skus[]（列表端点无），
  //      price 单位分（展示层 /100）；stock 为该 SKU 全仓聚合（后端 Q1-A 补齐）。
  //      mock 数据无 skus → undefined，选择器隐藏（与旧行为一致）。
  skus?: SkuOption[];
}

/** 规格选择器选项（Product.skus 元素，20261114 接真实 SKU 替代 variantTemplates 本地模板） */
export interface SkuOption {
  id: string;
  /** SKU 名（4 语，后端 name jsonb），pill 文案（拍板 Q2-A） */
  name: LocalizableText;
  /** 单位：分（展示 /100） */
  price: number;
  /** 全仓聚合库存；后端未返回（契约未同步）时 undefined → 不做缺货禁用 */
  stock?: number;
  imageUrl?: string | null;
}

/**
 * 批D D5/D11 就近仓可用性（GET /client/products/:id/warehouse-availability?lat&lng）。
 * Why: 契约按方案 v2 摘录定义（匹配失败返 available:false 非 404）；端点 MeiMart 仓批B/D11
 *      未部署，service 层挂门禁暂不发真实请求，端点上线后类型无需改动。@Public 只暴露仓
 *      name + 有货态，不含坐标。
 */
export interface WarehouseAvailability {
  matchedWarehouseId: string | null;
  warehouseName: string | null;
  quantity: number;
  available: boolean;
}

export interface CartItem {
  id: string;
  product: Product;
  quantity: number;
  selected: boolean;
  // Why: 用户加购时选的规格（如「500g」「大份」），有则在小卡片分类下展示，无则隐藏
  spec?: string;
  // 缺货履约闭环批2（2026-10-24）：缺货登记数量（可空——null/undefined = 未登记缺货，
  // 订单详情页据此渲染缺货 badge；购物车等场景恒 null 不受影响）
  outOfStockQty?: number | null;
  // 替换品批1（2026-10-29）：建议决策状态（可空——null/undefined = 无建议）；
  // 详情页 PENDING 渲染确认弹层，ACCEPTED/DECLINED 渲染结果徽标
  suggestionStatus?: 'PENDING' | 'ACCEPTED' | 'DECLINED' | null;
  suggestionDecidedAt?: string | null;
  // 替换品批1 P2-3 修复（2026-10-29）：建议目标摘要（原/替对比 + 差额行数据源，可空）
  suggestionItem?: { name: unknown; image: string | null; unitPrice: number } | null;
}

export interface Address {
  id: string;
  name: string;
  phone: string;
  province: string;
  city: string;
  district: string;
  detail: string;
  isDefault: boolean;
  // Why: 后端下单要求地址有经纬度（匹配仓库），地图选点后填充
  lat?: number | null;
  lng?: number | null;
  // Why: P16 决策 7 地址标签 —— 后端 Address.tag 是 String?：'home'/'company'/'school' 三个预置值，
  //      其余字符串视为自定义标签文本。null/undefined = 未设置（列表不显示 chip）
  tag?: string | null;
}

export interface Cart {
  items: CartItem[];
  totalPrice: number;
  totalItems: number;
  /** V5 已应用券折扣金额（后端有值才在结算栏显示 DISCOUNT 行，无值隐藏） */
  discountAmount?: number;
}

export interface PaymentMethod {
  id: string;
  /** 后端大写枚举 code（real 模式 GET /client/payments/methods 返回；mock 数据 id 的大写形式） */
  code?: string;
  /** 主标题，如 "LaisPay (Local Wallet)" */
  name: LocalizableText;
  /** 副标题，如 "Balance: $45.00" 或 "BNU / Mandiri" */
  subtitle?: LocalizableText;
  /** Material Symbols 图标名 */
  icon: string;
  /** 是否默认选中 */
  isDefault?: boolean;
  /** 是否启用（后端 enabled=false 不在列表下发，前端兜底字段） */
  enabled?: boolean;
  /**
   * Why: 批B 支付枚举补位（微信支付预留）— false = 占位渠道（WECHAT_GLOBAL/ALIPAY_CN/LOCAL_PSP），
   * 结算页渲染"即将上线"区且不可选中；后端 createOrder 同口径拒绝（E-PAYMENT-011）。
   * undefined 视为可用（旧 mock 数据兼容）。
   */
  available?: boolean;
  /** mock/stub 标识（WECHAT/PAYPAL/STRIPE/WECHAT_GLOBAL/ALIPAY_CN/LOCAL_PSP 为 true） */
  mockFlag?: boolean;
}

export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'PENDING_CONFIRM'
  | 'CONFIRMED'
  | 'PICKED'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED_PAID'
  | 'DELIVERED_UNPAID'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED';

export interface OrderEvent {
  id: string;
  eventType: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  operatorId: string | null;
  metadata: unknown;
  createdAt: string;
}

export type RiderInfo = {
  name?: string;
  phone?: string;
  avatar?: string;
  rating?: number;
  totalDeliveries?: number;
  vehicleType?: string;
};

export interface Order {
  id: string;
  orderNo: string;
  status: OrderStatus;
  items: CartItem[];
  totalPrice: number;
  createdAt: string;
  address?: Address;
  trackingNo?: string;
  // Why: P10 §8.1 D1/D2 - 费用字段（元单位，transformOrder 从后端分转换）+ 支付方式枚举（COD/BANK_TRANSFER/WECHAT/PAYPAL/STRIPE）
  deliveryFee?: number;
  discountAmount?: number;
  paymentMethod?: string;
  // Why: P10 §3.5 + P11 §3.2 骑手卡（RiderCard 共享件，后端项 1 就绪后 transformOrder 透传）
  rider?: RiderInfo;
  // Why: P10 Timeline 真实时间戳（§8.1 P0）— transformOrder 从 OrderRaw 映射，null 表示订单尚未到达该状态
  paidAt?: string | null;
  confirmedAt?: string | null;
  pickedAt?: string | null;
  deliveringAt?: string | null;
  deliveredAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  // Why: P10 §8.1 events[] 真实事件流，timeline 精细化的备用数据源 + P11 物流页共享
  events?: OrderEvent[];
  // Why: P28 订单结果页 - 待支付倒计时截止（ISO，= createdAt + 15min）。仅 PENDING_PAYMENT 有值，其他状态 null；
  //     后端就绪前前端用 createdAt + 15min 兜底计算（D11）
  payDeadline?: string | null;
  // Why: 批B ≈¥ 显示（微信支付预留）— 订单快照汇率（万分位，7.2345 → 72345）+ 人民币估算金额（分）。
  //     人民币通道（WECHAT/WECHAT_GLOBAL/ALIPAY_CN）下单锁定，非人民币通道 null
  exchangeRate?: number | null;
  estimatedCnyAmount?: number | null;
  // Why: 预约单（保证金批A T5-c / 批D D2）— 打烊时段下单的该仓下一次开门时间 ISO；即时单 null。
  //     result 页标注"接受预约 · {time} 可配送"
  scheduledFor?: string | null;
  // 替换品批1（2026-10-29 D9/D13）：下单替换策略（缺省/后端未升级 = null，前端按 ALLOW 展示）
  // + SPECIFY 白名单（仅 SPECIFY 有值）
  replacementPolicy?: 'ALLOW' | 'SPECIFY' | 'NONE' | 'CONTACT' | 'SHIP_PARTIAL' | null;
  allowedReplacementSkuIds?: string[] | null;
  // 订单备注（20261129 补全链路）：后端落库截断 200 字，null = 未填；详情页非 null 才渲染
  remark?: string | null;
}

export interface User {
  id: string;
  name: string;
  phone: string;
  email?: string;
  avatar?: string;
  // Why: P2 §4.2 会员/积分 - 可选，后端不返回时降级（隐藏 GOLD 标签 / 积分显 0）
  memberLevel?: string;
  points?: number;
  // 默认支付方式（方案乙批2 2026-10-22）：后端大写枚举 code，null/缺省=未设置（回退链后端偏好>本地缓存>默认 COD）
  defaultPaymentMethod?: string | null;
}

export interface Category {
  id: string;
  // Why: 跨端基建统一 批1（A4 透传）——后端多语 JSON 原样透传，渲染层 localize() 取值（原 service 层按当前语言烘焙成 string）
  name: LocalizableText;
  icon: string;
  /** 背景色（如 '#ecfdf5' for emerald-50），用于圆形头像底色 */
  color?: string;
  /** 边框色（如 '#d1fae5' for emerald-100），与 color 配套 */
  borderColor?: string;
  /** 缩略图 URL（若提供则渲染圆形图片替代图标） */
  image?: string;
  parentId?: string;
  /** 子分类（后端 children 就绪前为 undefined，前端隐藏子分类块，方案 P5 U3） */
  children?: Category[];
  /** Why: P6 §2.3 角标 - 'new'=绿色 NEW / 'hot'=红色 HOT，可选（无值不渲染） */
  badge?: 'new' | 'hot';
}

export type BannerTheme = 'primary' | 'emerald' | 'blue';

export interface Banner {
  id: string;
  /** 背景图片 URL（叠加在 gradient 之上，opacity 较低） */
  image: string;
  /** 主标题（与 HTML 的 `<h2>` 对应）；批1 A4 透传：多语 JSON，渲染层 localize() 取值 */
  title: LocalizableText;
  /** 副标题 / 描述（可选） */
  description?: string;
  /** 行动号召按钮文字（如 "SHOP NOW"），可选 */
  ctaLabel?: string;
  /** 卡片色调（决定渐变方向 + 装饰色），可选 — 默认 primary */
  theme?: BannerTheme;
  link?: string;
}

export type NotificationType = 'order' | 'promotion' | 'system';

export interface Notification {
  id: string;
  // Why: 批1 A4 透传——后端多语 JSON 原样透传，渲染层 localize() 取值（原 service 层烘焙成 string）
  title: LocalizableText;
  body: LocalizableText;
  type: NotificationType;
  read: boolean;
  createdAt: string;
  /**
   * 富内容数据（P23 D4/Q1 方案 A）：后端 data 原样透传，可选不破坏现有消费方。
   * NotificationItem 按 data?.orderId / endsAt 等条件渲染富内容，无 data 降级简单卡片。
   */
  data?: Record<string, unknown> | null;
}

export interface Review {
  id: string;
  // Why: §8 评论模块 — 评论归属的商品 id，详情页按此查询
  productId: string;
  userId: string;
  userName: string;
  rating: number;
  // Why: 批1 A4 透传——后端 I18nText JSON 原样透传，渲染层 localize() 取值（原 service 层烘焙成 string）
  content: LocalizableText;
  images?: string[];
  // Why: §8 评论模块 — 评价标签（quality/fresh 等，复用 review.tsx 的 6 标签体系）
  tags?: string[];
  // Why: §8 评论模块 — 是否已验证购买，true 时评论卡显示绿色 ✓ Verified Purchase
  isVerified?: boolean;
  // Why: §8 评论模块 — ISO 时间戳，前端用 formatRelativeTime 渲染「2 days ago」
  createdAt: string;
  // Why: 后端 ReviewView 派生字段（real 模式）：评论所属订单 + 分类 + 头像
  orderId?: string;
  category?: 'PRODUCT' | 'DELIVERY';
  avatarUrl?: string;
  // Why: P15 RB1 — 匿名评价标记，true 时 ReviewItem 显示「匿名用户」
  // （后端 toReviewView 返真实 userName + anonymous 标记，前端展示层隐藏）
  anonymous?: boolean;
  // Why: P15 多商品评价 — 审核状态（listOrderReviews 返，判断已评：APPROVED/PENDING 算已评，REJECTED 可重评）
  status?: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export interface TrackingStep {
  status: string;
  description: string;
  timestamp: string;
  location?: string;
}

export type OrderTab = OrderStatus | 'all';

export type BottomTab = 'home' | 'categories' | 'cart' | 'account';
