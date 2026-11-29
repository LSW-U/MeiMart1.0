import type { Dispatch, SetStateAction } from 'react';

// 20261129 后端枚举扩展落地：CONTACT（电话沟通）/ SHIP_PARTIAL（部分发货缺货退款）
// 替换原借道映射（ALLOW/SPECIFY）。SPECIFY 保留在后端契约里但 UI 不再暴露（原自选替换品已砍）。
export type ReplacementPolicy = 'CONTACT' | 'SHIP_PARTIAL' | 'NONE';

export interface OutOfStockPolicySheetProps {
  visible: boolean;
  onClose: () => void;
  /** 当前策略（受控） */
  policy: ReplacementPolicy;
  /** 策略变更（点选项即生效） */
  onPolicyChange: Dispatch<SetStateAction<ReplacementPolicy>>;
  testID?: string;
}
