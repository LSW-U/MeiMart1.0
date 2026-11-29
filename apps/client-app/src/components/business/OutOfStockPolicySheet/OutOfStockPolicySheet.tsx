import { ScrollView, Pressable, Text, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme, spacing, typography, borderRadius } from '@/theme';
import { Modal } from '@/components/ui/Modal/Modal';
import { Icon } from '@/components/ui/Icon';
import type { OutOfStockPolicySheetProps, ReplacementPolicy } from './OutOfStockPolicySheet.types';

// Why: 缺货策略底部弹层（20261129 用户参照外部截图拍板：平铺三选一卡收成摘要行 + action sheet）
//      选项即后端 replacementPolicy 枚举（枚举扩展 2026-11-29 后端已落地 CONTACT/SHIP_PARTIAL）
//      ⚠️ 无 HTML 原型（用户截图为外部 App 参考），视觉走 ui/Modal + CouponPicker 同款骨架
const POLICY_OPTIONS: { key: ReplacementPolicy; labelKey: string }[] = [
  { key: 'CONTACT', labelKey: 'checkout.outOfStock.contact' },
  { key: 'SHIP_PARTIAL', labelKey: 'checkout.outOfStock.shipPartial' },
  { key: 'NONE', labelKey: 'checkout.outOfStock.cancelAll' },
];

export function OutOfStockPolicySheet({
  visible,
  onClose,
  policy,
  onPolicyChange,
  testID,
}: OutOfStockPolicySheetProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title={t('checkout.outOfStock.title')}
      testID={testID}
    >
      <ScrollView style={styles.list} contentContainerStyle={{ gap: spacing.sm }}>
        {POLICY_OPTIONS.map((opt) => {
          const active = policy === opt.key;
          return (
            <Pressable
              key={opt.key}
              testID={`oos-policy-${opt.key}`}
              onPress={() => {
                onPolicyChange(opt.key);
                onClose();
              }}
              style={[
                styles.optionRow,
                // 选中态（方案A 20261129）：透明底 + 主色描边 + 字变红——与 CouponPicker
                // 选中语义（描边加粗 + check_circle）同构；不用 primary-container 实底
                //（dark 模式是深红实底，深色文字撞底割裂）
                active && {
                  borderColor: colors.primary,
                  borderWidth: 2,
                },
              ]}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              accessibilityLabel={t(opt.labelKey)}
            >
              <Text
                style={[
                  styles.optionText,
                  { color: active ? colors.primary : colors['on-surface'] },
                ]}
              >
                {t(opt.labelKey)}
              </Text>
              {active && <Icon symbol="check_circle" size={22} color={colors.primary} />}
            </Pressable>
          );
        })}
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  list: { maxHeight: 420 },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderRadius: borderRadius.md,
    gap: spacing.sm,
    // 常态描边 1px（占位防选中 2px 时布局跳动；常态透明，选中覆盖 primary + 2px）
    borderWidth: 1,
    borderColor: 'transparent',
  },
  optionText: { ...typography['body-md'], fontWeight: '600', flexShrink: 1 },
});
