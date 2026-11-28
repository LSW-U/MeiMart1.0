import { StyleSheet, Text, View } from 'react-native';
import { useTheme, typography } from '@/theme';

export interface SummaryRowProps {
  label: string;
  value: string;
  /** 行文字颜色（label 常规 / value 加粗同色）；默认 on-surface */
  color?: string;
  testID?: string;
}
