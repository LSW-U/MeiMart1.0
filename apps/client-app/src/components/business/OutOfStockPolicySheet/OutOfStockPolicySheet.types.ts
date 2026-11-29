import type { Dispatch, SetStateAction } from 'react';

export type ReplacementPolicy = 'ALLOW' | 'SPECIFY' | 'NONE';

export interface OutOfStockPolicySheetProps {
  visible: boolean;
  onClose: () => void;
  /** 当前策略（受控） */
  policy: ReplacementPolicy;
  /** 策略变更（点选项即生效） */
  onPolicyChange: Dispatch<SetStateAction<ReplacementPolicy>>;
  /** SPECIFY 白名单 skuId 集合（受控） */
  allowedSkuIds: string[];
  onToggleSku: (skuId: string | null | undefined) => void;
  /** 白名单至少一项校验失败标记（沿用 checkout 的 specifyInvalid 口径） */
  specifyInvalid: boolean;
  /** 白名单候选 = 购物车选中项（product.name + defaultSkuId） */
  items: { id: string; name: string; defaultSkuId: string | null | undefined }[];
  testID?: string;
}
