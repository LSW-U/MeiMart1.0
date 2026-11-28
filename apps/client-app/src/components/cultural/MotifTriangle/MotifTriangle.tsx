import { View } from 'react-native';
import type { MotifTriangleProps } from './MotifTriangle.types';

// uma-lulik-silhouette 三角纹样（HTML 原型 clip-path polygon 三角形 → RN border 三角实现）。
// 收编自 address/{edit,list,map}.tsx 三份逐字节相同的私有定义（复用批次 20261129）。
export function MotifTriangle({ size, color, opacity }: MotifTriangleProps) {
  return (
    <View
      style={{
        width: 0,
        height: 0,
        borderLeftWidth: size / 2,
        borderRightWidth: size / 2,
        borderBottomWidth: size,
        borderLeftColor: 'transparent',
        borderRightColor: 'transparent',
        borderBottomColor: color,
        opacity,
      }}
    />
  );
}
