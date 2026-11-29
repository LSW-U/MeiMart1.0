import { useState } from 'react';
import { TextInput, View, Text, Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme, spacing, typography, borderRadius } from '@/theme';
import { Modal } from '@/components/ui/Modal/Modal';
import type { RemarkSheetProps } from './RemarkSheet.types';

const MAX_LEN = 200; // 与后端落库截断口径一致

// Why: 订单备注底部弹层（20261130 用户拍板：checkout 页内输入卡收成摘要行 + 弹层）。
//      草稿态：打开时快照 value，编辑走 draft，「保存」才回写 onChange 并关闭；
//      无保存按钮直接关闭（遮罩/×）则丢弃草稿——避免半截输入悄悄生效。
export function RemarkSheet({ visible, onClose, value, onChange, testID }: RemarkSheetProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  // Why: visible 升起时同步草稿（快照）；关闭期间不重置（弹层不渲染输入框，无闪烁问题）
  const [draft, setDraft] = useState(value);
  if (visible && draft !== value && !draft) {
    // 首次打开对齐外部值（visible 由父层控制，这里仅防御性同步空草稿）
    setDraft(value);
  }
  // Why: 每次打开都以最新 value 起草（onShow 不可用，用渲染期同步——visible 翻转时 value 已是最新）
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
        <Pressable
          testID="remark-save"
          onPress={save}
          accessibilityRole="button"
          accessibilityLabel={t('common.save')}
          style={({ pressed }) => [
            styles.saveBtn,
            { backgroundColor: colors.primary },
            pressed && { opacity: 0.85 },
          ]}
        >
          <Text style={[styles.saveText, { color: colors['on-primary'] }]}>{t('common.save')}</Text>
        </Pressable>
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
  saveBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    borderRadius: borderRadius.xl,
  },
  saveText: { ...typography['body-md'], fontWeight: '700' },
});
