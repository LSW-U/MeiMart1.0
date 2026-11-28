// ProfilePage - 还原自 ProfilePage.html + P2 优化原型（usercard-new + Discover + Account&Service）
// HTML -> RN 行数比：306 -> ~520（含 P2 重构样式）
// 满足 CLAUDE.md 规则 #28 的 30% 门槛（实际 170%）
// P2 Commit 1: UI 布局重构（数据接入见 Commit 2，dark mode 收尾见 Commit 3）
// 批5 拆分（C-P3-14）：常量/配置数组抽到 profile-sections/shared.ts，
//   ProfileHeader / ProfileEmpty 抽到 profile-sections/。主文件保留路由壳 + 登录态
//   组装（usercard-new banner + points-strip + 订单宫格 + Discover + 功能菜单 + footer），
//   行为零变更（纯搬移；本组件用到的样式留在主文件）。
import { StyleSheet, View, Text, ScrollView, Pressable } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import {
  useTheme,
  spacing,
  layout,
  typography,
  shadowPresets,
  borderRadius,
  textStyle,
  fontFamilies,
} from '@/theme';
import { APP_VERSION } from '@/utils/appInfo';
import { SafeAreaWrapper } from '@/components/layout/SafeAreaWrapper';
import { StatusBarConfig } from '@/components/layout/StatusBar';
import { ErrorState } from '@/components/feedback/ErrorState';
import { Icon } from '@/components/ui/Icon';
import { TaisPattern } from '@/components/cultural/TaisPattern';
import { useProfile } from '@/services/queries/useUser';
import { useCoupons } from '@/services/queries/usePromotion';
import { useFavorites } from '@/services/queries/useFavorites';
import { useOrderCounts } from '@/services/queries/useOrders';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import { SafeImage } from '@/components/ui/SafeImage/SafeImage';
import { PageErrorBoundary } from '@/components/feedback/PageErrorBoundary/PageErrorBoundary';
import { PageSkeleton } from '@/components/feedback/PageSkeleton/PageSkeleton';
import {
  DEFAULT_AVATAR,
  ORDER_ENTRIES,
  FUNCTION_ITEMS,
  DISCOVER_ENTRIES,
  type DiscoverEntry,
  type FunctionItem,
} from './profile-sections/shared';
import { ProfileHeader } from './profile-sections/ProfileHeader';
import { ProfileEmpty } from './profile-sections/ProfileEmpty';

// 20261111 拍板：常购清单迁出宫格（→发现模块），宫格剩 5 格一行摆满，横向滑动整体
//   删除（原 CELL_INTERVAL/snapToInterval/decelerationRate 随之删；见 shared.ts ORDER_ENTRIES）

export default function ProfilePage() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { data: user, isLoading, isError, refetch } = useProfile();
  // P2 §4.3 统计条 + §4.1 订单 badge 数据源（auth gating 由各 hook 内部处理）
  const { data: coupons } = useCoupons();
  const { data: favorites } = useFavorites();
  const orderCounts = useOrderCounts();
  // badge 计数：OrderGroupKey 有值，'after-sales' 无值 -> ?? 0 不显示 badge
  const getCount = (id: string): number =>
    (orderCounts as Record<string, number | undefined>)[id] ?? 0;
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  // 未登录分支（Fix-18：ProfileEmptyPage HTML 还原）
  if (!isAuthenticated) {
    return <ProfileEmpty />;
  }

  if (isLoading) {
    return (
      <SafeAreaWrapper edges={['top', 'bottom']} style={{ backgroundColor: colors.background }}>
        <StatusBarConfig />
        <ProfileHeader />
        <PageSkeleton variant="list" rows={4} />
      </SafeAreaWrapper>
    );
  }
  if (isError || !user) {
    return (
      <SafeAreaWrapper edges={['top', 'bottom']} style={{ backgroundColor: colors.background }}>
        <StatusBarConfig />
        <ProfileHeader />
        <ErrorState message={t('errors.profile')} onRetry={() => refetch()} />
      </SafeAreaWrapper>
    );
  }

  // P2 §4.2/§4.3 派生展示值：会员标志始终显示（无 memberLevel 时灰度，而非隐藏）/ 积分默认 0 / 优惠券按未用 / 收藏全量
  const memberLevel = user.memberLevel;
  const hasMember = Boolean(memberLevel);
  const memberBadgeText = (memberLevel ?? 'gold').toUpperCase(); // 非会员时显灰度 GOLD（"待解锁"语义）
  const points = user.points ?? 0;
  const couponCount = (coupons ?? []).length;
  const favoriteCount = (favorites ?? []).length;

  const onItemPress = (item: FunctionItem) => {
    if (item.id === 'logout') {
      // 第四轮修复 P1-1（D3）：清持久化缓存收口进 clearAuth（authStore 内直调）——
      // 本页原直调 clearPersistedQueryCache 移除，7 条登出路径统一走 clearAuth
      clearAuth();
      router.replace('/(auth)/login');
      return;
    }
    if (item.route) router.push(item.route);
  };

  // P2 §6: Discover 功能 C1 占位 -> toast「功能开发中」（功能按 F2->F1->F4->F3 后续实现）
  // 20261110 补：带 route 的格（领券中心直达）真实跳转，无 route 的保持占位 toast
  const onDiscoverPress = (entry: DiscoverEntry) => {
    if (entry.route) {
      router.push(entry.route);
      return;
    }
    toast.info(t('profile.featureComingSoon', { defaultValue: 'Feature coming soon' }));
  };

  return (
    <PageErrorBoundary pageName="profile">
      <SafeAreaWrapper
        edges={['top', 'bottom']}
        style={{ backgroundColor: colors.background, flex: 1 }}
      >
        <StatusBarConfig />
        <ProfileHeader />

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* usercard-new: 红底渐变 banner + 积分/优惠券/收藏三格统计条（§3.1 锁定） */}
          <View style={[styles.userCardNew, shadowPresets.md]}>
            {/* member-banner */}
            {/* 批后 dark 验收回炉（方案B）：dark Primary Palette 全量沿用 light 值（colors.ts dark 段注释），
                本 banner 渐变/字/图标直接走 token 即同 light 视觉，前轮 isBannerDark 固定分支已删 */}
            <LinearGradient
              colors={[colors.primary, colors['primary-container']]} // 渐变终点对齐 primary-container token（原 #b53026 固定 hex）
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.memberBanner}
            >
              {/* 编织背景：TaisPattern 叠层（文化母题，用户要求补上），绝对定位铺在内容下层 */}
              <View style={styles.bannerPattern} pointerEvents="none">
                <TaisPattern height={140} opacity={0.2} />
              </View>
              <Pressable
                onPress={() => router.push('/profile/edit')}
                style={styles.memberRow}
                accessibilityRole="button"
                accessibilityLabel={t('profile.edit')}
              >
                <View style={styles.avatarNewWrap}>
                  {/* 批3 P2-2：头像走 thumb（单例非列表，不传 recyclingKey/lazy） */}
                  <SafeImage
                    source={{ uri: user.avatar ?? DEFAULT_AVATAR }}
                    style={styles.avatarNew}
                    variant="thumb"
                  />
                </View>
                <View style={styles.memberText}>
                  <View style={styles.memberNameRow}>
                    <Text
                      style={[styles.memberName, { color: colors['on-primary'] }]}
                      numberOfLines={1}
                    >
                      {user.name}
                    </Text>
                    {/* GOLD 胶囊：半透明白底（§3.1）；非会员灰度显示（不隐藏，"待解锁"视觉） */}
                    <View style={[styles.memberBadge, !hasMember && styles.memberBadgeMuted]}>
                      <Text
                        style={[
                          styles.memberBadgeText,
                          { color: colors['on-primary'] },
                          !hasMember && styles.memberBadgeTextMuted,
                        ]}
                      >
                        {memberBadgeText}
                      </Text>
                    </View>
                  </View>
                  {/* 会员等级行始终显示，非会员灰度（与胶囊同步） */}
                  <View style={styles.memberTier}>
                    <Icon
                      symbol="workspace_premium"
                      size={13}
                      color={
                        hasMember
                          ? colors['tertiary-fixed-dim']
                          : // 批1 P1-1 豁免：非会员灰度图标叠 LinearGradient(colors.primary→#b53026) 固定视觉，
                            // 白色半透明弱化语义（非遮罩/非 token 底），light/dark 同值——上报总指挥知悉
                            'rgba(255,255,255,0.3)'
                      }
                    />
                    <Text style={[styles.memberTierText, !hasMember && styles.memberTierTextMuted]}>
                      {t('profile.goldMember')}
                    </Text>
                  </View>
                </View>
                <View style={styles.editBtnNew}>
                  <Icon symbol="edit" size={18} color={colors['on-primary']} />
                </View>
              </Pressable>
            </LinearGradient>
            {/* points-strip 三格统计条 - §4.3 接 user.points / useCoupons(未用) / useFavorites(全量) */}
            <View
              style={[
                styles.pointsStrip,
                // V13：底色提一档对齐原型 rgba(255,233,230,.4)≈surface-container-high
                {
                  backgroundColor: colors['surface-container-high'],
                  borderTopColor: colors['outline-variant'],
                },
              ]}
            >
              <Pressable
                style={styles.pointsCell}
                accessibilityRole="button"
                accessibilityLabel={t('profile.pointsUnit')}
              >
                <Text style={[styles.pointsNum, { color: colors.primary }]}>
                  {points.toLocaleString('en-US')}
                </Text>
                <Text style={[styles.pointsLabel, { color: colors.secondary }]}>
                  {t('profile.pointsUnit')}
                </Text>
                <Icon
                  symbol="chevron_right"
                  size={12}
                  color={colors.outline}
                  style={styles.pointsChevron}
                />
              </Pressable>
              <Pressable
                style={[
                  styles.pointsCell,
                  {
                    borderLeftColor: colors['outline-variant'],
                    borderLeftWidth: StyleSheet.hairlineWidth,
                  },
                ]}
                onPress={() => router.push('/coupons')}
                accessibilityRole="button"
                accessibilityLabel={t('profile.coupons')}
              >
                <Text style={[styles.pointsNumMuted, { color: colors['on-surface-variant'] }]}>
                  {couponCount}
                </Text>
                <Text style={[styles.pointsLabel, { color: colors.secondary }]}>
                  {t('profile.coupons')}
                </Text>
                <Icon
                  symbol="chevron_right"
                  size={12}
                  color={colors.outline}
                  style={styles.pointsChevron}
                />
              </Pressable>
              <Pressable
                style={[
                  styles.pointsCell,
                  {
                    borderLeftColor: colors['outline-variant'],
                    borderLeftWidth: StyleSheet.hairlineWidth,
                  },
                ]}
                onPress={() => router.push('/favorites')}
                accessibilityRole="button"
                accessibilityLabel={t('profile.favorites')}
              >
                <Text style={[styles.pointsNumMuted, { color: colors['on-surface-variant'] }]}>
                  {favoriteCount}
                </Text>
                <Text style={[styles.pointsLabel, { color: colors.secondary }]}>
                  {t('profile.favorites')}
                </Text>
                <Icon
                  symbol="chevron_right"
                  size={12}
                  color={colors.outline}
                  style={styles.pointsChevron}
                />
              </Pressable>
            </View>
          </View>

          {/* 1. My Orders 订单宫格（透明底 primary 图标 + badge 白描边圈，§3.2） */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors['surface-container-lowest'] },
              shadowPresets.sm,
            ]}
          >
            <View style={styles.ordersHead}>
              <Text style={[styles.ordersTitle, { color: colors['on-surface'] }]}>
                {t('profile.orders')}
              </Text>
              {/* 20261110 拍板：右上角「查看全部」删除——入口迁宫格「全部订单」格
                  （审查 B1 勘误：ProfileEmpty 未登录态用的是 viewAllOrdersLogin，
                  viewAllOrders 已死 key 四语删除） */}
            </View>
            {/* 20261111 拍板：滑动删后改普通 row View——horizontal ScrollView 下 flex:1
                对主轴不分配宽度（格宽塌成内容宽，间隙失衡）；5 格一行摆满无需滚动 */}
            <View style={styles.ordersGridContent}>
              {ORDER_ENTRIES.map((entry) => (
                <Pressable
                  key={entry.id}
                  onPress={() => entry.route && router.push(entry.route)}
                  style={({ pressed }) => [styles.orderCell, pressed && { opacity: 0.7 }]}
                  accessibilityRole="button"
                  accessibilityLabel={t(entry.labelKey)}
                >
                  <View style={styles.orderTileNew}>
                    <Icon symbol={entry.icon} size={30} color={colors.primary} />
                    {/* §4.1 badge 接 useOrderCounts 派生计数，无值（0）隐藏不显示假数据 */}
                    {getCount(entry.id) > 0 ? (
                      <View
                        style={[
                          styles.orderBadge,
                          {
                            backgroundColor: colors.primary,
                            borderColor: colors['surface-container-lowest'],
                          },
                        ]}
                      >
                        <Text style={[styles.orderBadgeText, { color: colors['on-primary'] }]}>
                          {getCount(entry.id)}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={[styles.orderLabel, { color: colors['on-surface-variant'] }]}>
                    {t(entry.labelKey)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* 2. Discover 快捷功能宫格（透明底 primary 图标，Invite/Seller 标 NEW，§3.3） */}
          {/* P1-23：outline 4.35:1 → on-surface-variant 9.03:1（11px 小字达 AA） */}
          <Text style={[styles.sectionLabel, { color: colors['on-surface-variant'] }]}>
            {t('profile.sectionDiscover')}
          </Text>
          <View
            style={[
              styles.quickGrid,
              { backgroundColor: colors['surface-container-lowest'] },
              shadowPresets.sm,
            ]}
          >
            {DISCOVER_ENTRIES.map((entry) => (
              <Pressable
                key={entry.id}
                onPress={() => onDiscoverPress(entry)}
                style={({ pressed }) => [styles.quickCell, pressed && { opacity: 0.7 }]}
                accessibilityRole="button"
                accessibilityLabel={t(entry.labelKey)}
              >
                <View style={styles.quickIcon}>
                  <Icon symbol={entry.icon} size={28} color={colors.primary} />
                </View>
                <Text style={[styles.quickLabel, { color: colors['on-surface-variant'] }]}>
                  {t(entry.labelKey)}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* 3. Account & Service 单卡（圆角色块图标，§3.4） */}
          {/* P1-23：outline 4.35:1 → on-surface-variant 9.03:1（11px 小字达 AA） */}
          <Text style={[styles.sectionLabel, { color: colors['on-surface-variant'] }]}>
            {t('profile.sectionAccount')}
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: colors['surface-container-lowest'] },
              shadowPresets.sm,
            ]}
          >
            {FUNCTION_ITEMS.map((item, idx) => (
              <Pressable
                key={item.id}
                testID={`menu-${item.id}`}
                onPress={() => onItemPress(item)}
                style={({ pressed }) => [
                  styles.funcRow,
                  idx > 0 && {
                    borderTopColor: colors['outline-variant'],
                    borderTopWidth: StyleSheet.hairlineWidth,
                  },
                  pressed && { opacity: 0.7 },
                ]}
                accessibilityRole="button"
                accessibilityLabel={t(item.labelKey)}
              >
                <View style={styles.funcLeft}>
                  <View
                    style={[styles.funcIconWrap, { backgroundColor: colors['surface-container'] }]}
                  >
                    <Icon symbol={item.icon} size={20} color={colors.primary} />
                  </View>
                  <Text
                    style={[
                      styles.funcLabel,
                      { color: item.isError ? colors.primary : colors['on-surface'] },
                    ]}
                  >
                    {t(item.labelKey)}
                  </Text>
                </View>
                <Icon symbol="chevron_right" size={20} color={colors.outline} />
              </Pressable>
            ))}
          </View>

          {/* Footer Logo / App Version */}
          <View style={styles.footerLogo}>
            <Text style={[styles.footerTitle, { color: colors.primary }]}>{t('home.appName')}</Text>
            <Text style={[styles.footerVersion, { color: colors['on-surface-variant'] }]}>
              {`v${APP_VERSION}`}
            </Text>
          </View>
        </ScrollView>
      </SafeAreaWrapper>
    </PageErrorBoundary>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: layout['container-margin'],
    paddingTop: spacing.md,
    paddingBottom: 24,
    gap: spacing.md,
  },
  // === usercard-new ===
  userCardNew: {
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
  },
  memberBanner: {
    padding: spacing.lg,
    paddingBottom: spacing.lg + 6,
    position: 'relative', // Why: 承载 bannerPattern 绝对定位的 TaisPattern 叠层
    overflow: 'hidden', // Why: 裁剪 TaisPattern（screenWidth 渲染）到 banner 范围，不溢出到 points-strip
  },
  bannerPattern: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    width: '100%',
  },
  avatarNewWrap: {
    width: 64,
    height: 64,
    borderRadius: 999,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.35)', // 原因：头像白边叠在红底 banner 上，dark 不变
    overflow: 'hidden',
    flexShrink: 0,
  },
  avatarNew: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  memberText: {
    flex: 1,
    gap: 4,
    minWidth: 0,
  },
  memberNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  memberName: {
    ...typography.h2,
    fontWeight: '700',
    fontSize: 18,
    // 批1 D9：on-primary 渲染期 :164 inline 注入（memberBanner = colors.primary token 底，D2 字跟底走）
    flexShrink: 1,
  },
  memberBadge: {
    backgroundColor: 'rgba(255,255,255,0.25)', // 原因：GOLD 胶囊半透明白底（§3.1），叠红底 dark 不变
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 4,
  },
  memberBadgeText: {
    ...textStyle('badge-caps'),
    // 批1 D9：on-primary 渲染期 :169 inline 注入（GOLD 胶囊叠红底，非会员灰度态由 memberBadgeTextMuted 覆盖）
  },
  // 非会员灰度态（始终显示会员标志，但不活跃）
  memberBadgeMuted: {
    backgroundColor: 'rgba(0,0,0,0.2)', // 原因：非会员灰度胶囊叠红底，dark 不变
  },
  memberBadgeTextMuted: {
    color: 'rgba(255,255,255,0.5)',
  },
  memberTier: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  memberTierText: {
    fontSize: 11,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.85)', // 原因：会员等级副文字叠红底，dark 不变
  },
  memberTierTextMuted: {
    color: 'rgba(255,255,255,0.4)',
  },
  editBtnNew: {
    width: 36,
    height: 36,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)', // 原因：编辑按钮半透明白底叠红底，dark 不变
    flexShrink: 0,
  },
  // === points-strip ===
  pointsStrip: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  pointsCell: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    gap: 3,
  },
  pointsNum: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: fontFamilies.serif,
  },
  pointsNumMuted: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: fontFamilies.serif,
  },
  pointsLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  pointsChevron: {
    position: 'absolute',
    right: 4,
    top: '50%',
    marginTop: -6,
  },
  // === card 通用 ===
  card: {
    borderRadius: borderRadius.xl,
    padding: spacing.md,
  },
  // === orders ===
  ordersHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    paddingHorizontal: spacing.xs,
  },
  ordersTitle: {
    ...typography.h3,
    fontWeight: '700',
    fontSize: 15,
  },
  // 20261110 拍板：viewAllBtn/viewAllText 样式随右上角入口删除（ProfileEmpty 未登录态有自己副本）
  // 20261111 拍板：滑动删后 5 格一行摆满——固定 80 宽 5×80+4×15=460 超屏，改 flex:1 平分
  //   （badge 凸出仍由 ordersGridContent.paddingTop 提供顶部空间）
  // 20261111 二次修：ScrollView→View（horizontal 容器主轴不参与 flex 分配，flex:1 失效
  //   格宽塌成内容宽间隙失衡）；row 布局显式声明
  ordersGridContent: {
    flexDirection: 'row',
    gap: 15, // 20261110 三调：12→15（用户验收试档）
    // Why: badge top:-5 凸出仍需 6px 顶部空间防被父卡 overflow 裁（8a95976 已由 ScrollView 换 View，View 不裁剪，本注释随段更新）
    paddingTop: 6,
  },
  orderCell: {
    flex: 1,
    alignItems: 'center',
    gap: 8, // 20261110 试档：6→8 图标与文字再松一档（用户验收）
  },
  orderTileNew: {
    width: '100%',
    aspectRatio: 1,
    maxWidth: 40, // 20261110 拍板：72→40 缩到贴近图标（用户反馈图标与文字间隙大；根因是方块占位 (72-30)/2≈21px 撑出空隙）
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  orderBadge: {
    position: 'absolute',
    top: -5,
    right: -5,
    zIndex: 1, // Why: 防 icon 覆盖（凸出可见性由 ordersGridContent.paddingTop 提供；20261111 审查🟡2：原 ScrollView 裁剪理由已随横滑删除失效）
    minWidth: 18, // 20261109 拍板：17→18 两位数不被挤压截断
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 999,
    borderWidth: 2, // §3.2 badge 白描边圈
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderBadgeText: {
    // 批1 D9：on-primary 渲染期 :309 inline 注入（orderBadge 底 = colors.primary token，D2 字跟底走）
    fontSize: 10,
    fontWeight: '700',
  },
  orderLabel: {
    fontSize: 13, // 20261110 拍板：12→13 调大（用户反馈字小）
    fontWeight: '600',
    textAlign: 'center',
  },
  // === section label ===
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    paddingHorizontal: spacing.xs,
    marginTop: 2,
  },
  // === Discover quick-grid ===
  quickGrid: {
    flexDirection: 'row',
    borderRadius: borderRadius.xl,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
  },
  quickCell: {
    flex: 1,
    alignItems: 'center',
    gap: 8, // 20261110 试档：3→8 与订单宫格同改（用户验收图文纵向 8）
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    position: 'relative',
  },
  quickIcon: {
    // 20261110 拍板：40×40 固定方块→贴近图标（同 orderTileNew，占位方块是间隙根因）；
    //   图标 22→28 后容器跟随 28×28（用户反馈发现格图标未变大）
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  quickLabel: {
    fontSize: 13, // 20261110 拍板：12→13 与订单宫格同改
    fontWeight: '600',
    textAlign: 'center',
  },
  // === funcs ===
  funcRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  funcLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  funcIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  funcLabel: {
    ...typography['body-md'],
    fontWeight: '500',
  },
  // === footer ===
  footerLogo: {
    alignItems: 'center',
    paddingTop: spacing.xl,
    paddingBottom: 0,
    opacity: 0.3,
    gap: 2,
  },
  footerTitle: {
    ...typography.h1,
    fontWeight: '700',
    letterSpacing: -1,
  },
  footerVersion: {
    ...typography['label-caps'],
    fontSize: 10,
  },
});
