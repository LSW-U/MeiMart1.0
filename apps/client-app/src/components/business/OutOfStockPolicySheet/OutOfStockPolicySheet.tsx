import { ScrollView, Pressable, View, Text, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme, spacing, typography, borderRadius } from '@/theme';
import { Modal } from '@/components/ui/Modal/Modal';
import { Icon } from '@/components/ui/Icon';
import type { OutOfStockPolicySheetProps, ReplacementPolicy } from './OutOfStockPolicySheet.types';

// Why: 缺货策略底部弹层（20261129 用户参照外部截图拍板：平铺三选一卡收成摘要行 + action sheet）
//      选项即后端 replacementPolicy 枚举 ALLOW/SPECIFY/NONE；SPECIFY 选中后在弹层内展开白名单选品
//      ⚠️ 无 HTML 原型（用户截图为外部 App 参考），视觉走 ui/Modal + CouponPicker 同款骨架
const POLICY_OPTIONS: { key: ReplacementPolicy; labelKey: string }[] = [
  { key: 'ALLOW', labelKey: 'checkout.replacement.allow' },
  { key: 'SPECIFY', labelKey: 'checkout.replacement.specify' },
  { key: 'NONE', labelKey: 'checkout.replacement.none' },
];

export function OutOfStockPolicySheet({
  visible,
  onClose,
  policy,
  onPolicyChange,
  allowedSkuIds,
  onToggleSku,
  specifyInvalid,
  items,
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
            <View key={opt.key}>
              <Pressable
                testID={`oos-policy-${opt.key}`}
                onPress={() => onPolicyChange(opt.key)}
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
              {/* SPECIFY 选中后弹层内展开白名单选品（原平铺卡 pickHint/checkbox 逻辑搬家，状态仍由 checkout 持有） */}
              {opt.key === 'SPECIFY' && active && (
                <View style={[styles.specBox, { borderTopColor: colors['outline-variant'] }]}>
                  <Text style={[styles.specHint, { color: colors['on-surface-variant'] }]}>
                    {t('checkout.replacement.pickHint', { count: allowedSkuIds.length })}
                  </Text>
                  {items.map((item) => {
                    const picked =
                      item.defaultSkuId != null && allowedSkuIds.includes(item.defaultSkuId);
                    return (
                      <Pressable
                        key={item.id}
                        testID={`oos-spec-pick-${item.id}`}
                        onPress={() => onToggleSku(item.defaultSkuId)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: picked }}
                        style={styles.specRow}
                      >
                        <Icon
                          symbol={picked ? 'check_box' : 'check_box_outline_blank'}
                          size={20}
                          color={picked ? colors.primary : colors.outline}
                        />
                        <Text
                          style={[styles.specName, { color: colors['on-surface'] }]}
                          numberOfLines={1}
                        >
                          {item.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                  {specifyInvalid && (
                    <Text style={[styles.specWarn, { color: colors.semantic.warning }]}>
                      {t('checkout.replacement.specifyEmpty')}
                    </Text>
                  )}
                </View>
              )}
            </View>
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
    // 常态描边 1px（占位防选中 2px 时布局跳动；常态色 outline-variant，选中覆盖 primary）
    borderWidth: 1,
    borderColor: 'transparent',
  },
  optionText: { ...typography['body-md'], fontWeight: '600', flexShrink: 1 },
  specBox: {
    marginTop: -spacing.xs,
    marginLeft: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: spacing.xs,
  },
  specHint: { ...typography['body-sm'] },
  specRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  specName: { ...typography['body-md'], flexShrink: 1 },
  specWarn: { ...typography['body-sm'] },
});
