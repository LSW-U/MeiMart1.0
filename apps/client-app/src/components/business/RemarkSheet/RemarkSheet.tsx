import { useState } from 'react';
import { TextInput, View, Text, Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme, spacing, typography, borderRadius } from '@/theme';
import { Modal } from '@/components/ui/Modal/Modal';
import { Button } from '@/components/ui/Button';
import type { RemarkSheetProps } from './RemarkSheet.types';

const MAX_LEN = 200; // 与后端落库截断口径一致

// 快捷备注预设（20261130 用户拍板：一键填充）。key 对应 checkout.remark.presets.<key> 四语 i18n
const PRESET_KEYS = ['door', 'frontDesk', 'noCall', 'callFirst'] as const;

// Why: 订单备注底部弹层（20261130 用户拍板：checkout 页内输入卡收成摘要行 + 弹层）。
//      草稿态：打开时快照 value，编辑走 draft，「保存」才回写 onChange 并关闭；
//      无保存按钮直接关闭（遮罩/×）则丢弃草稿——避免半截输入悄悄生效。
export function RemarkSheet({ visible, onClose, value, onChange, testID }: RemarkSheetProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  // Why: visible 升起时同步草稿（快照）；关闭期间不重置（弹层不渲染输入框，无闪烁问题）
  const [draft, setDraft] = useState(value);
  // Why: 每次打开都以最新 value 起草（渲染期同步——visible 翻转时 value 已是最新）
  const [lastVisible, setLastVisible] = useState(visible);
  if (visible !== lastVisible) {
    setLastVisible(visible);
    if (visible) setDraft(value);
  }

  const save = () => {
    const trimmed = draft.trim().slice(0, MAX_LEN);
    onChange(trimmed);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title={t('checkout.remark.label')}
      testID={testID}
      footer={
        // Why: 用 ui/Button（fullWidth 固定高度）——原自定义 saveBtn 在 Modal footer
        // row 容器里被拉伸成窄高条（用户截图实证变形），CheckoutAddressModal 同款用法无此问题
        <Button
          label={t('common.save')}
          variant="primary"
          fullWidth
          onPress={save}
          testID="remark-save"
        />
      }
    >
      <View>
        <TextInput
          testID="remark-input"
          value={draft}
          onChangeText={(v) => setDraft(v.slice(0, MAX_LEN))}
          placeholder={t('checkout.remark.placeholder')}
          placeholderTextColor={colors.outline}
          multiline
          maxLength={MAX_LEN}
          autoFocus
          accessibilityLabel={t('checkout.remark.label')}
          style={[
            styles.input,
            {
              color: colors['on-surface'],
              borderColor: colors['outline-variant'],
              backgroundColor: colors['surface-container-lowest'],
            },
          ]}
        />
        <Text style={[styles.counter, { color: colors.outline }]}>
          {draft.length}/{MAX_LEN}
        </Text>
        {/* 快捷备注 chips（20261130）：点选直接填入（覆盖式），再次点同 chip 清空恢复；
            当前 draft 恰等于某预设时该 chip 高亮（primary 描边+字色） */}
        <View style={styles.chipWrap}>
          {PRESET_KEYS.map((key) => {
            const presetText = t(`checkout.remark.presets.${key}`);
            const active = draft === presetText;
            return (
              <Pressable
                key={key}
                testID={`remark-preset-${key}`}
                onPress={() => setDraft(active ? '' : presetText)}
                accessibilityRole="button"
                accessibilityLabel={presetText}
                accessibilityState={{ selected: active }}
                style={[
                  styles.chip,
                  {
                    borderColor: active ? colors.primary : colors['outline-variant'],
                    backgroundColor: active
                      ? colors.primary + '14' // 原因：选中态 8% primary tint（'14'≈0x14），与支付卡选中同口径
                      : colors['surface-container'],
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? colors.primary : colors['on-surface-variant'] },
                  ]}
                >
                  {presetText}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  input: {
    ...typography['body-md'],
    minHeight: 96,
    textAlignVertical: 'top',
    borderWidth: 1,
    borderRadius: borderRadius.md,
    padding: spacing.md,
  },
  counter: {
    ...typography['label-caps-sm'],
    alignSelf: 'flex-end',
    marginTop: spacing.xs,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.xl,
    borderWidth: 1,
  },
  chipText: { ...typography['body-sm'] },
});
