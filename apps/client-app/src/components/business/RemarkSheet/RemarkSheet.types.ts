import type { Dispatch, SetStateAction } from 'react';

// 订单备注底部弹层（20261130 用户拍板：checkout 页内 72px 输入卡收成摘要行 + 弹层，
// 同 OutOfStockPolicySheet 模式）。后端落库截断 200 字，maxLength 与 checkout 原口径一致。
export interface RemarkSheetProps {
  visible: boolean;
  onClose: () => void;
  /** 当前备注值（受控，与 checkout 页 state 双向绑定） */
  value: string;
  /** 备注变更（点保存即生效并关弹层） */
  onChange: Dispatch<SetStateAction<string>>;
  testID?: string;
}
