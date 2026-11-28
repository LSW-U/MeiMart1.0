/**
 * 颜色主题（Material Design 3 色板，源自 HTML 原型）
 * 完整色板：40 个配置色 + 6 个文化装饰色
 */

type CulturalColors = {
  gold: string;
  warmWhite: string;
  orange: string;
  amber: string;
  splashBg: string;
  diamondRed: string;
  coral: string;
};

type SemanticColors = {
  success: string;
  'success-container': string;
  info: string;
  'info-container': string;
  warning: string;
  'warning-container': string;
  /** P0-4：warning 浅容器上的前景文字（light 深棕 on #fef3c7 ≈7:1；dark 浅琥珀 on #78350f） */
  'on-warning': string;
  /** P0-4：白字徽章安全绿底（light 加深 #047857 ≈5.2:1；dark 复用 success 亮色配 on-primary 深字） */
  'badge-success': string;
  /** P0-4：白字徽章安全橙底（light 加深 #B45309 ≈4.7:1；dark 复用 warning 亮色配 on-primary 深字） */
  'badge-warning': string;
  error: string;
  'error-container': string;
  /** 折扣 / 省钱 / 安全支付提示（纯绿 green-600，区别于 emerald 系 success） */
  positive: string;
  'positive-container': string;
  /** 批2 P2-1 收编：positive 浅容器/纯绿底上的前景文字（light 白（与 on-primary 同值，双主题自洽）；dark 深字保证对比） */
  'on-positive': string;
  /** 批2 审查 P1-1：warning 实底（semantic.warning 非 container）上的前景文字——on-warning 立项底是 container（深棕），叠实底 dark 浅橙需深字 */
  'on-warning-strong': string;
};

/**
 * 引导页专属命名空间（视觉统一批，Stitch「Modern Timorese Heritage」深红暖调）
 * Why: 仅 onboarding 页采用的独立视觉体系（总指挥拍板不动全局 token），
 *      light 单套；dark 模式本批维持 light 视觉（设计稿仅 light，降级声明）。
 */
export type OnboardingColors = {
  /** 页面暖象牙底 #fff8f7 */
  bg: string;
  /** 深红主色 #961813（圆点/主按钮/中心图标/屋顶线饰） */
  primary: string;
  /** 标题色 #261816 */
  'on-surface': string;
  /** 正文/Skip 色 #59413d */
  'on-surface-variant': string;
  /** inactive 圆点 #e1bfba */
  outline: string;
  /** 卡底三段渐变 low→mid→high #fff0ee/#ffe9e6/#fce2df */
  'card-low': string;
  'card-mid': string;
  'card-high': string;
  /** 光晕渐变 primary-fixed #ffdad5 / tertiary-fixed-dim #f5be4c */
  'glow-from': string;
  'glow-to': string;
  /** 白圆底（surface-container-lowest/90，兼作徽章白 icon 色） */
  'icon-circle': string;
  /** 右下角深红徽章底 #b83228（primary-container） */
  badge: string;
  /** 顶/底栏 blur 底色（#fff8f7 80%） */
  bar: string;
};

export type AppColors = {
  primary: string;
  'primary-container': string;
  'on-primary': string;
  'on-primary-container': string;
  'on-primary-fixed': string;
  'on-primary-fixed-variant': string;
  'primary-fixed': string;
  'primary-fixed-dim': string;
  'inverse-primary': string;
  'surface-tint': string;
  secondary: string;
  'secondary-container': string;
  'on-secondary': string;
  'on-secondary-container': string;
  'on-secondary-fixed': string;
  'on-secondary-fixed-variant': string;
  'secondary-fixed': string;
  'secondary-fixed-dim': string;
  tertiary: string;
  'tertiary-container': string;
  'on-tertiary': string;
  'on-tertiary-container': string;
  'on-tertiary-fixed': string;
  'on-tertiary-fixed-variant': string;
  'tertiary-fixed': string;
  'tertiary-fixed-dim': string;
  error: string;
  'error-container': string;
  'on-error': string;
  'on-error-container': string;
  background: string;
  surface: string;
  'surface-variant': string;
  'surface-container': string;
  'surface-container-low': string;
  'surface-container-lowest': string;
  'surface-container-high': string;
  'on-background': string;
  'on-surface': string;
  'on-surface-variant': string;
  'inverse-surface': string;
  'inverse-on-surface': string;
  outline: string;
  'outline-variant': string;
  /** P0-2：输入框占位符文字色（原 outline-variant #e1bfba 对白底仅 1.70:1） */
  placeholder: string;
  /** P2-32：弹层遮罩统一档（原 Modal/PhotoUploadTile/checkout 四档 0.4~0.55 各写，单值收编） */
  scrim: string;
  /** 批1：图片叠层遮罩（hero/member banner 等 token 底上的半透明黑，light 档/dark 加深保证对比） */
  overlay: string;
  /** 批2 D4：评分星标金色（amber-500；dark 提亮） */
  'star-active': string;
  /** 批2 D4：售后处理中深琥珀文字（amber-700；dark 提亮） */
  'processing-amber': string;
  /** 批2 D4：售后处理中琥珀图标（amber-500；dark 提亮） */
  'processing-amber-icon': string;
  cultural: CulturalColors;
  semantic: SemanticColors;
  onboarding: OnboardingColors;
};

export const lightColors: AppColors = {
  // Primary Palette（品牌红/东帝汶文化红）
  primary: '#961813',
  'primary-container': '#b83228',
  'on-primary': '#ffffff',
  'on-primary-container': '#ffd8d3',
  'on-primary-fixed': '#410001',
  'on-primary-fixed-variant': '#8e120e',
  'primary-fixed': '#ffdad5',
  'primary-fixed-dim': '#ffb4aa',
  'inverse-primary': '#ffb4aa',
  'surface-tint': '#b02d23',

  // Secondary Palette（中性灰）
  secondary: '#5d5f5f',
  'secondary-container': '#dfe0e0',
  'on-secondary': '#ffffff',
  'on-secondary-container': '#616363',
  'on-secondary-fixed': '#1a1c1c',
  'on-secondary-fixed-variant': '#454747',
  'secondary-fixed': '#e2e2e2',
  'secondary-fixed-dim': '#c6c6c7',

  // Tertiary Palette（金色/琥珀色 — 文化强调色）
  tertiary: '#634700',
  'tertiary-container': '#825d00',
  'on-tertiary': '#ffffff',
  'on-tertiary-container': '#ffdc9f',
  'on-tertiary-fixed': '#271900',
  'on-tertiary-fixed-variant': '#5d4200',
  'tertiary-fixed': '#ffdea5',
  'tertiary-fixed-dim': '#f5be4c',

  // Error Palette
  error: '#ba1a1a',
  'error-container': '#ffdad6',
  'on-error': '#ffffff',
  'on-error-container': '#93000a',

  // Surface Palette（暖粉白色，微调往白靠：原 #fff8f7 离白15，现 #fffafa 离白10）
  background: '#fffafa',
  surface: '#fffafa',
  'surface-variant': '#fae8e6',
  'surface-container': '#fff0ee',
  'surface-container-low': '#fff5f4',
  'surface-container-lowest': '#ffffff',
  'surface-container-high': '#fdecea',
  'on-background': '#261816',
  'on-surface': '#261816',
  'on-surface-variant': '#59413d',
  'inverse-surface': '#3c2d2b',
  'inverse-on-surface': '#ffedea',

  // Outline Palette
  outline: '#8d706c',
  'outline-variant': '#e1bfba',
  // P0-2：占位符独立 token（outline-variant 对白底 1.70:1 不达标；取 outline 同值 4.35:1）
  placeholder: '#8d706c',
  // P2-32：弹层遮罩单档收编（双主题同值）
  scrim: 'rgba(0,0,0,0.5)',
  // 批1：图片叠层遮罩 light 档。分工：scrim=弹层遮罩单档（P2-32）；overlay=图片与 token 底叠层双主题（light 0.45 / dark 0.6）
  overlay: 'rgba(0,0,0,0.45)',
  // 批2 D4：琥珀系（星标评分 / 售后处理中）
  'star-active': '#f59e0b',
  'processing-amber': '#b45309',
  'processing-amber-icon': '#f59e0b',

  // 文化装饰色（非配置内联色值）
  cultural: {
    gold: '#D4A030',
    warmWhite: '#FAF7F2',
    orange: '#F97316',
    amber: '#F5BE4C',
    splashBg: '#FFF8F1',
    diamondRed: '#a20513',
    coral: '#D85A30',
  },

  // 语义色（用于状态提示 / pill 配色；container 取自 orderStatusConfig 现有 bg，主色为通用语义角色色）
  semantic: {
    success: '#059669',
    'success-container': '#d1fae5',
    info: '#1d4ed8',
    'info-container': '#dbeafe',
    warning: '#F57C00',
    'warning-container': '#fef3c7',
    // P0-4：白×橙/浅底组合清零——pill 前景走 on-warning，徽章底走 badge-*（dark 取值见下）
    'on-warning': '#7a3d00',
    // 批2 审查 P1-1：on-warning 立项底是 warning-container（深棕），叠 warning 实底（dark #FFB74D 浅橙）时
    //   #fde68a ≈1.4:1 不可读——补 on-warning-strong（实底用深字档）：light 与 on-warning 同值，dark 深棕
    'on-warning-strong': '#7a3d00',
    'badge-success': '#047857',
    'badge-warning': '#B45309',
    error: '#C62828',
    'error-container': '#fee2e2',
    // 折扣 / 省钱 / 安全支付（green-600/50，纯绿，与 emerald 系 success 区分）
    positive: '#16a34a',
    'positive-container': '#f0fdf4',
    // 批2 P2-1 收编：light 正绿底白字（与批1 on-primary 同值，渲染等价）
    'on-positive': '#ffffff',
  },

  // 引导页专属（Stitch「Modern Timorese Heritage」深红暖调，仅 onboarding 页采用；
  // dark 同值——设计稿仅 light，dark 模式本批维持 light 视觉，规格 §三 降级声明）
  onboarding: {
    bg: '#fff8f7',
    primary: '#961813',
    'on-surface': '#261816',
    'on-surface-variant': '#59413d',
    outline: '#e1bfba',
    'card-low': '#fff0ee',
    'card-mid': '#ffe9e6',
    'card-high': '#fce2df',
    'glow-from': '#ffdad5',
    'glow-to': '#f5be4c',
    'icon-circle': '#ffffff',
    badge: '#b83228',
    bar: '#fff8f7',
  },
} as const;

/**
 * 暗色主题（Material Design 3 dark theme 规范推导）
 * HTML 原型仅声明 `darkMode: "class"` 未实际实现暗色样式，
 * 此处按 M3 dark theme 标准推导：容器色与 on-* 色对调，背景翻转为深色。
 */
export const darkColors: AppColors = {
  // Primary Palette
  // 批后 dark 验收回炉（方案B，总指挥拍板）：dark Primary Palette 全量沿用 light 值——
  // 底色（渐变/按钮/chip）与前景（文字/图标）dark 视觉同 light。
  // ⚠️ 已知代价（总指挥知悉）：primary #961813 作文字/图标色 on dark bg ≈2:1（tab 激活字、
  // seeAllText、splash slogan 等 ≈164 处），低于 AA，暗底可读性弱——换品牌一致性的明确取舍。
  // HTML 原型未定义 dark，不违反 light 等价；豁免先例 = onboarding 命名空间「dark 维持 light 视觉」。
  primary: '#961813',
  'primary-container': '#b83228',
  'on-primary': '#ffffff',
  'on-primary-container': '#ffd8d3',
  'on-primary-fixed': '#410001',
  'on-primary-fixed-variant': '#8e120e',
  'primary-fixed': '#ffdad5',
  'primary-fixed-dim': '#ffb4aa',
  'inverse-primary': '#ffb4aa',
  'surface-tint': '#b02d23',

  // Secondary Palette
  secondary: '#c6c6c7',
  'secondary-container': '#454747',
  'on-secondary': '#303030',
  'on-secondary-container': '#dadbc0',
  'on-secondary-fixed': '#1a1c1c',
  'on-secondary-fixed-variant': '#a9abb0',
  'secondary-fixed': '#e2e2e2',
  'secondary-fixed-dim': '#c6c6c7',

  // Tertiary Palette
  tertiary: '#f5be4c',
  'tertiary-container': '#5d4200',
  'on-tertiary': '#3f2d00',
  'on-tertiary-container': '#ffdea5',
  'on-tertiary-fixed': '#271900',
  'on-tertiary-fixed-variant': '#d9a237',
  'tertiary-fixed': '#ffdea5',
  'tertiary-fixed-dim': '#f5be4c',

  // Error Palette
  error: '#ffb4ab',
  'error-container': '#93000a',
  'on-error': '#690005',
  'on-error-container': '#ffdad6',

  // Surface Palette
  background: '#201A19',
  surface: '#201A19',
  'surface-variant': '#59413d',
  'surface-container': '#362f2d',
  'surface-container-low': '#2c2524',
  'surface-container-lowest': '#1a1413',
  'surface-container-high': '#413a38',
  'on-background': '#ffedea',
  'on-surface': '#ffedea',
  // 批后 dark 验收回炉（方案A，总指挥拍板）：粉调暖灰 #e1bfba → M3 dark neutral 标准值 #cac4c7
  // （dark 目测否决底栏未激活态粉色；on 暗底 ≈8.8:1）。连带：全仓次级文字（时间戳/说明文字等）同步去粉调。
  'on-surface-variant': '#cac4c7',
  'inverse-surface': '#ffedea',
  'inverse-on-surface': '#201A19',

  // Outline Palette
  outline: '#9c8c89',
  'outline-variant': '#59413d',
  // P0-2：对 dark surface-container-lowest #1a1413 ≈5.7:1（取 dark outline 同值）
  placeholder: '#9c8c89',
  // P2-32：弹层遮罩单档收编（双主题同值）
  scrim: 'rgba(0,0,0,0.5)',
  // 批1：图片叠层遮罩 dark 档（加深保证叠 token 底对比）
  overlay: 'rgba(0,0,0,0.6)',
  // 批2 D4：琥珀系 dark 提亮
  'star-active': '#fbbf24',
  'processing-amber': '#fbbf24',
  'processing-amber-icon': '#fbbf24',

  // 文化装饰色（暗色版调整亮度）
  cultural: {
    // 批后 dark 验收回炉（方案B 延伸，总指挥拍板）：gold/orange/diamondRed dark 同 light——
    // gold on 暗底 7.25:1 / orange 6.12:1，提亮版无必要；diamondRed 全仓 0 消费（仅类型定义，
    // 同值零风险）。warmWhite/splashBg/coral 保留 dark 专属值（skyline 背景/闪屏底/热度字，翻转语义不可同）。
    gold: '#D4A030',
    warmWhite: '#3b2f2d',
    orange: '#F97316',
    amber: '#F5BE4C',
    splashBg: '#201A19',
    diamondRed: '#a20513',
    coral: '#FFB4A6',
  },

  // 语义色（暗色版调整亮度）
  semantic: {
    success: '#34D399',
    'success-container': '#064e3b',
    info: '#60A5FA',
    'info-container': '#1e3a8a',
    warning: '#FFB74D',
    'warning-container': '#78350f',
    // P0-4 dark：on-warning 浅琥珀 on #78350f ≈7:1；badge-* 复用亮色配深字（badge 字色走各自 on-* 实底档，见批2 P1-1 分档）
    'on-warning': '#fde68a',
    // 批2 审查 P1-1：on-warning-strong 实底档（dark #FFB74D 浅橙底配深棕字 ≈6:1）
    'on-warning-strong': '#7a3d00',
    'badge-success': '#34D399',
    'badge-warning': '#FFB74D',
    error: '#EF9A9A',
    'error-container': '#7f1d1d',
    positive: '#4ADE80',
    'positive-container': '#052e16',
    // 批2 P2-1 收编：dark 浅绿底深字（对比保证）
    'on-positive': '#052e16',
  },

  // 引导页专属：dark 模式本批维持 light 视觉（规格 §三），与 light 同值
  onboarding: {
    bg: '#fff8f7',
    primary: '#961813',
    'on-surface': '#261816',
    'on-surface-variant': '#59413d',
    outline: '#e1bfba',
    'card-low': '#fff0ee',
    'card-mid': '#ffe9e6',
    'card-high': '#fce2df',
    'glow-from': '#ffdad5',
    'glow-to': '#f5be4c',
    'icon-circle': '#ffffff',
    badge: '#b83228',
    bar: '#fff8f7',
  },
} as const;
