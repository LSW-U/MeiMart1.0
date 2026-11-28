import { StyleSheet, Text, View } from 'react-native';
import { useTheme, typography } from '@/theme';
import type { SummaryRowProps } from './SummaryRow.types';

/**
 * 订单/价格摘要的「label …… value」行（复用批次 20261129：原 app/order/[id].tsx
 * 私有 SummaryRow 上移共享；tracking.tsx 手写三行同款样式一并收编）。
 * Total 行不在此（两页 totalRow 均带 dashed 分隔 + priceDisplayLg，留页面自有）。
 */
export function SummaryRow({ label, value, color, testID }: SummaryRowProps) {
  const { colors } = useTheme();
  const c = color ?? colors['on-surface'];
  return (
    <View testID={testID} style={styles.row}>
      <Text style={[styles.label, { color: c }]}>{label}</Text>
      <Text style={[styles.value, { color: c }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    ...typography['body-sm'],
  },
  value: {
    ...typography['body-sm'],
    fontWeight: '600',
  },
});
