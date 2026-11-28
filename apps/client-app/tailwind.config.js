// 批3 D8（方案 A）：此文件非设计 Token 真值源，仅保留 NativeWind 接线最小配置。
// 样式真值源 = src/theme/colors.ts（AppColors，ThemeProvider 双主题下发）——
// NativeWind 未激活，`className=` 全仓 0 使用（ StyleSheet 精细翻译路线），
// 原「设计 Token 字典」colors/spacing/shadow extend 已删除（防与 colors.ts 漂移；
// 历史文档引用 docs/style-strategy.md 不存在，一并移除）。
/** @type {import('tailwindcss').Config} */
module.exports = {
  presets: [require('nativewind/preset')],
  darkMode: 'class',
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  theme: {},
  plugins: [],
};
