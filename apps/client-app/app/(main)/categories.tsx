// CategoryPage — 还原自 CategoryPage.html（368 行）
// HTML → RN 行数比：368 → ~470（含样式）
// 满足 CLAUDE.md 规则 #28 的 30% 门槛（实际 128%）
// Fix-15: Primary tais-pattern Header + 侧栏图标 + Daily Deals + 分类标题 + TaisDivider + HOT PRODUCTS + VIEW ALL + Skeleton
// 优化: 商品卡片整体可点击跳转 + 加购按钮真正加购 + 真实商品替换 mock + 商品网格 2 列 8 个
import { useCallback, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, Text, Pressable, ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme, spacing, typography, borderRadius } from '@/theme';
import { useBottomReserve } from '@/hooks/useBottomReserve';
import { SafeAreaWrapper } from '@/components/layout/SafeAreaWrapper';
import { PrimaryHeader } from '@/components/layout/PrimaryHeader';
import { StatusBarConfig } from '@/components/layout/StatusBar';
import { ErrorState } from '@/components/feedback/ErrorState';
import { EmptyState } from '@/components/feedback/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Icon } from '@/components/ui/Icon';
import { HorizontalProductCard } from '@/components/business/HorizontalProductCard/HorizontalProductCard';
import { resolveBadges } from '@/utils/resolveBadges';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCategories, useSubCategories } from '@/services/queries/useCatalog';
import { useProductsByCategory, useProducts } from '@/services/queries/useProducts';
import { useAddToCart } from '@/services/queries/useCart';
import {
  FloatingCartBar,
  type FloatingCartBarRef,
} from '@/components/business/FloatingCartBar/FloatingCartBar';
import { useLocalizer } from '@/i18n';
import { toast } from '@/store/toastStore';
import type { Product, Category } from '@/types';
import { SafeImage } from '@/components/ui/SafeImage/SafeImage';

// Why: 侧栏分类改用后端 useCategories() 真实数据（含图片），移除硬编码 SIDEBAR_CATEGORIES

// Why: HOT_PRODUCTS mock 已删除，改用 useProductsByCategory 获取真实商品

export default function CategoriesPage() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  // Why: 底部留白动态算——浮动 BottomNav(56) + 底部手势条 inset + 余量 8 + 购物车条(64)。
  //   此前静态 96px 盖住滚动到底的入口按钮（20261116 用户实测反馈），已抽 useBottomReserve 单点收敛。
  //   20261116 用户调参：两侧各收 24px（覆盖组件实际高度比留白小，全量留白偏空）
  const bottomReserve = useBottomReserve({ withCartBar: true }) - 24;
  // 原因：批1 A4 透传后 Category.name 是 LocalizableText，渲染层 localize() 取值
  const localize = useLocalizer();
  const { categoryId: urlCategoryId } = useLocalSearchParams<{ categoryId?: string }>();
  const {
    data: categories,
    isLoading: catLoading,
    isError: catError,
    refetch: catRefetch,
  } = useCategories();
  // Why: pickedId 只存"用户显式选择"，未选时回落到 URL 参数（同页复用 / 带新 categoryId 进入也能跟随），
  //       再回落到第一个分类。旧 bug：直连时分类 id 为 ''，查询拿到 undefined 被 enabled:false 禁用 → 热门商品恒空态
  const [pickedId, setPickedId] = useState<string | null>(null);
  // 方案 C：滚动收面板——ref 命令式，8px 阈值在此把关（区分点击残留滚动 vs 主动滑动）
  const fcbRef = useRef<FloatingCartBarRef>(null);
  const lastScrollY = useRef(0);
  const handleContentScroll = useCallback((y: number) => {
    if (Math.abs(y - lastScrollY.current) > 8) fcbRef.current?.dismissPanel();
    lastScrollY.current = y;
  }, []);
  const requestedId = pickedId ?? urlCategoryId ?? null;
  // Why: categories 加载后兜底 —— requestedId 为空或不在列表里则取第一个分类。
  //       商品查询 / 侧栏高亮 / VIEW ALL 全部消费这一个值，保证三处永远一致
  const activeId = categories?.find((c) => c.id === requestedId)?.id ?? categories?.[0]?.id ?? '';
  // Why: P3 - 子分类筛选：点击子分类时设 subActiveId，useProductsByCategory 查子分类商品；
  //      切大类时清空（侧栏 onPress），未选子分类时查大类（后端返所有子分类商品，§5）
  const [subActiveId, setSubActiveId] = useState<string | null>(null);
  const {
    data: products,
    isLoading: prodLoading,
    isError: prodError,
    refetch: prodRefetch,
  } = useProductsByCategory(subActiveId ?? (activeId || undefined));
  const { data: allProducts } = useProducts();
  const addToCartMutation = useAddToCart();
  // Why: P5 U4 筛选栏 - sortMode 驱动 sortedProducts（前端排序，HOT PRODUCTS 消费）
  const [sortMode, setSortMode] = useState<'popular' | 'discount' | 'price-asc' | 'price-desc'>(
    'popular',
  );
  const sortedProducts = useMemo(() => {
    if (!products) return [];
    const sorted = [...products];
    switch (sortMode) {
      case 'discount':
        return sorted.sort((a, b) => {
          const da = a.originalPrice && a.originalPrice > a.price ? a.originalPrice - a.price : 0;
          const db = b.originalPrice && b.originalPrice > b.price ? b.originalPrice - b.price : 0;
          return db - da;
        });
      case 'price-asc':
        return sorted.sort((a, b) => a.price - b.price);
      case 'price-desc':
        return sorted.sort((a, b) => b.price - a.price);
      default: // popular
        return sorted.sort((a, b) => (b.salesCount ?? 0) - (a.salesCount ?? 0));
    }
  }, [products, sortMode]);

  // Why: P5 U3 - 子分类 hook 驱动，后端 children 未就绪时返空数组，整块隐藏
  const subCategories = useSubCategories(activeId);

  // Why: "为你推荐"取所有商品的前 4 个（排除当前分类），丰富页面内容
  const recommended = (allProducts ?? [])
    .filter((p) => !products?.some((cp) => cp.id === p.id))
    .slice(0, 4);

  // Why: 加购成功提示
  // Why: 批3 A7 —— HorizontalProductCard 为 React.memo，回调 useCallback 稳定引用
  const handleAddToCart = useCallback(
    (product: Product) => {
      addToCartMutation.mutate(
        { product, quantity: 1 },
        {
          onSuccess: () =>
            toast.success(t('product.addedToCart', { defaultValue: 'Added to cart' })),
          onError: () =>
            toast.error(t('product.addToCartFailed', { defaultValue: 'Add to cart failed' })),
        },
      );
    },
    [addToCartMutation, t],
  );

  // Why: 批3 P2-2 —— HPC 签名 (product)=>void，直传稳定 handler（消灭内联箭头）
  const handleCardPress = useCallback((p: Product) => router.push(`/product/${p.id}`), []);

  if (catLoading) {
    return (
      <SafeAreaWrapper edges={['top', 'bottom']} style={{ backgroundColor: colors.background }}>
        <StatusBarConfig />
        <CategoriesHeader />
        <ContentSkeleton />
      </SafeAreaWrapper>
    );
  }
  if (catError || !categories) {
    return (
      <SafeAreaWrapper edges={['top', 'bottom']} style={{ backgroundColor: colors.background }}>
        <StatusBarConfig />
        <CategoriesHeader />
        <ErrorState message={t('errors.categories')} onRetry={() => catRefetch()} />
      </SafeAreaWrapper>
    );
  }

  return (
    <SafeAreaWrapper
      edges={['top', 'bottom']}
      style={{ backgroundColor: colors.background, flex: 1 }}
    >
      <StatusBarConfig />
      <CategoriesHeader />

      <View style={styles.body}>
        {/* 侧栏 */}
        <View
          style={[
            styles.sidebar,
            {
              backgroundColor: colors['surface-container-low'],
              borderRightColor: colors['outline-variant'],
            },
          ]}
        >
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: bottomReserve }}
          >
            {categories.map((cat) => (
              <SidebarItem
                key={cat.id}
                category={cat}
                active={cat.id === activeId}
                onPress={() => {
                  setPickedId(cat.id);
                  // Why: P3 - 切大类时清空子分类筛选（避免旧大类子分类残留）
                  setSubActiveId(null);
                }}
              />
            ))}
          </ScrollView>
        </View>

        {/* 内容区 */}
        <View style={styles.contentWrap}>
          {prodLoading ? (
            <ContentSkeleton />
          ) : (
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={[styles.contentInner, { paddingBottom: bottomReserve }]}
              showsVerticalScrollIndicator={false}
              scrollEventThrottle={16}
              onScroll={({ nativeEvent }) => handleContentScroll(nativeEvent.contentOffset.y)}
            >
              {/* 子分类圆形图标（hook 驱动，无数据隐藏；横向滚动） */}
              {subCategories.length > 0 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  nestedScrollEnabled
                  contentContainerStyle={styles.subGrid}
                >
                  {subCategories.map((sub) => {
                    const subActive = sub.id === subActiveId;
                    return (
                      <Pressable
                        key={sub.id}
                        // Why: P3 - 点击子分类筛选商品（toggle：再点取消，返大类全部商品）
                        onPress={() => setSubActiveId(subActive ? null : sub.id)}
                        style={styles.subItem}
                        accessibilityRole="button"
                        accessibilityLabel={localize(sub.name)}
                        accessibilityState={{ selected: subActive }}
                      >
                        <View
                          style={[
                            styles.subIcon,
                            {
                              backgroundColor: colors['surface-container-high'],
                              // Why: P3 - 选中态边框高亮 primary
                              borderColor: subActive ? colors.primary : colors['outline-variant'],
                            },
                          ]}
                        >
                          {/* 批3 P2-2：子分类图，thumb+lazy+recyclingKey（同侧栏） */}
                          <SafeImage
                            source={{ uri: sub.image ?? '' }}
                            style={styles.subImage}
                            variant="thumb"
                            lazy
                            recyclingKey={sub.id}
                          />
                        </View>
                        <Text
                          style={[
                            styles.subLabel,
                            { color: subActive ? colors.primary : colors['on-surface'] },
                          ]}
                          numberOfLines={1}
                        >
                          {localize(sub.name)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}

              {/* P5 U4 筛选栏 - 右对齐纯文字，3 chip（Popular/Discount/Price↕） */}
              <View style={styles.filterBar}>
                <Pressable
                  onPress={() => setSortMode('popular')}
                  style={styles.filterChip}
                  hitSlop={4}
                  accessibilityRole="button"
                  accessibilityLabel={t('category.sortPopular')}
                >
                  <Text
                    style={[
                      styles.filterText,
                      {
                        color:
                          sortMode === 'popular' ? colors.primary : colors['on-surface-variant'],
                      },
                    ]}
                  >
                    {t('category.sortPopular')}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setSortMode('discount')}
                  style={styles.filterChip}
                  hitSlop={4}
                  accessibilityRole="button"
                  accessibilityLabel={t('category.sortDiscount')}
                >
                  <Text
                    style={[
                      styles.filterText,
                      {
                        color:
                          sortMode === 'discount' ? colors.primary : colors['on-surface-variant'],
                      },
                    ]}
                  >
                    {t('category.sortDiscount')}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setSortMode(sortMode === 'price-asc' ? 'price-desc' : 'price-asc')}
                  style={[styles.filterChip, styles.filterPrice]}
                  hitSlop={4}
                  accessibilityRole="button"
                  accessibilityLabel={t('category.sortPrice')}
                >
                  <Text
                    style={[
                      styles.filterText,
                      {
                        color:
                          sortMode === 'price-asc' || sortMode === 'price-desc'
                            ? colors.primary
                            : colors['on-surface-variant'],
                      },
                    ]}
                  >
                    {t('category.sortPrice')}
                  </Text>
                  <Icon
                    symbol="swap_vert"
                    size={16}
                    color={
                      sortMode === 'price-asc' || sortMode === 'price-desc'
                        ? colors.primary
                        : colors['on-surface-variant']
                    }
                  />
                </Pressable>
              </View>

              {/* HOT PRODUCTS */}
              <View style={styles.hotHeader}>
                <Text style={[styles.hotTitle, { color: colors['on-surface-variant'] }]}>
                  {t('category.hotProducts')}
                </Text>
                <View style={[styles.hotLine, { backgroundColor: colors['outline-variant'] }]} />
              </View>

              {prodError ? (
                <ErrorState message={t('errors.products')} onRetry={() => prodRefetch()} />
              ) : !products || products.length === 0 ? (
                /* 批2 阶段2（D8 审计裁定 3）：自实现空态 Text 换 EmptyState（loading 局部骨架保留豁免） */
                <EmptyState title={t('category.empty')} icon="magnify" />
              ) : (
                <View style={styles.hotListColumn}>
                  {/* §9-2 横向化 - 竖版双列 → 纵向列表 HorizontalProductCard */}
                  {sortedProducts.slice(0, 8).map((p) => (
                    <HorizontalProductCard
                      key={p.id}
                      product={p}
                      onPress={handleCardPress}
                      onAddToCart={handleAddToCart}
                      badge={resolveBadges(p, t)[0]}
                      showRating
                    />
                  ))}
                </View>
              )}

              {/* 为你推荐 */}
              {recommended.length > 0 && (
                <>
                  <View style={[styles.hotHeader, { marginTop: spacing.lg }]}>
                    <Text style={[styles.hotTitle, { color: colors['on-surface-variant'] }]}>
                      {t('category.recommendForYou', { defaultValue: 'Recommended For You' })}
                    </Text>
                    <View
                      style={[styles.hotLine, { backgroundColor: colors['outline-variant'] }]}
                    />
                  </View>
                  <View style={styles.hotListColumn}>
                    {recommended.map((p) => (
                      <HorizontalProductCard
                        key={p.id}
                        product={p}
                        onPress={handleCardPress}
                        onAddToCart={handleAddToCart}
                        showRating
                      />
                    ))}
                  </View>
                </>
              )}

              {/* VIEW ALL PRODUCTS 按钮 */}
              <Pressable
                onPress={() =>
                  router.push({ pathname: '/product/list', params: { category: activeId } })
                }
                style={({ pressed }) => [
                  styles.viewAllBtn,
                  { borderColor: colors.primary },
                  pressed && {
                    backgroundColor:
                      colors.primary + '0D' /* 原因：pressed 5% tint（8位 hex '0D'≈5%）*/,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={t('category.viewAllProductsA11y')}
              >
                <Text style={[styles.viewAllText, { color: colors.primary }]}>
                  {t('category.viewAllProducts')}
                </Text>
              </Pressable>
            </ScrollView>
          )}
        </View>
      </View>

      {/* 20261111 拍板：底部悬浮购物车条（垫在 BottomNav 上方，空车隐藏；组件自取 useCart）。
          方案 C：滚动商品流即收面板（8px 阈值在页面 handler 把关） */}
      <FloatingCartBar ref={fcbRef} onPress={() => router.push('/(main)/cart')} />
    </SafeAreaWrapper>
  );
}

// Why: 侧栏单项 - 图片渲染 + onError fallback 到 tag 图标
function SidebarItem({
  category,
  active,
  onPress,
}: {
  category: Category;
  active: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const [imageError, setImageError] = useState(false);
  // 原因：批1 A4 透传后渲染层 localize() 取值
  const localize = useLocalizer();
  const hasImage = Boolean(category.image) && !imageError;
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.sidebarItem,
        active && {
          backgroundColor: colors.primary + '1F' /* 原因：active 12% tint 背景 */,
          borderLeftColor: colors.primary,
        },
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={localize(category.name)}
    >
      {hasImage ? (
        <SafeImage
          source={{ uri: category.image! }}
          style={styles.sidebarImage}
          variant="thumb"
          lazy
          recyclingKey={category.id}
          onError={() => setImageError(true)}
          accessible={false}
        />
      ) : (
        <MaterialCommunityIcons
          name="tag"
          size={22}
          color={active ? colors.primary : colors['on-surface-variant']}
        />
      )}
      <Text
        style={[
          styles.sidebarLabel,
          {
            color: active ? colors.primary : colors['on-surface-variant'],
          },
        ]}
        numberOfLines={1}
      >
        {localize(category.name)}
      </Text>
    </Pressable>
  );
}

// Primary tais-pattern Header（HTML 第 141-153 行）
function CategoriesHeader() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <PrimaryHeader
      title={t('tabs.categories')}
      showLocation
      locationLabel={t('home.locationLabel')}
      onLocationPress={() => router.push('/address/map')}
      rightActions={
        <Pressable
          onPress={() => router.push('/search')}
          hitSlop={8}
          style={headerActionStyles.btn}
          accessibilityRole="button"
          accessibilityLabel={t('common.search')}
        >
          {/* 批1 P2-2（D2 替换口径）：底=PrimaryHeader colors.primary token（与 cart.tsx:176 同构）→ 字跟底走 on-primary，
              原「红底搜索图标白字 dark 不变」保留口径被推翻 */}
          <Icon symbol="search" size={24} color={colors['on-primary']} />
        </Pressable>
      }
    />
  );
}

const headerActionStyles = StyleSheet.create({
  btn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

// Skeleton 加载状态（HTML 第 188-218 行）
function ContentSkeleton() {
  return (
    <View style={{ flex: 1, paddingHorizontal: spacing.md, paddingTop: spacing.lg }}>
      {/* Sub-category circles */}
      <View style={styles.skelSubGrid}>
        {[0, 1].map((i) => (
          <View key={i} style={styles.skelSubItem}>
            <Skeleton width={80} height={80} variant="circle" />
            <View style={{ marginTop: spacing.sm }}>
              <Skeleton width={64} height={12} />
            </View>
          </View>
        ))}
      </View>
      {/* Hot products skeleton */}
      <View style={{ marginTop: spacing.xl }}>
        <View style={styles.skelHotGrid}>
          {[0, 1].map((i) => (
            <View key={i} style={styles.skelHotCard}>
              <Skeleton width="100%" height={120} radius={borderRadius.lg} />
              <View style={{ marginTop: spacing.xs }}>
                <Skeleton width="80%" height={14} />
              </View>
              <View style={{ marginTop: spacing.xs }}>
                <Skeleton width={50} height={20} />
              </View>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    flexDirection: 'row',
  },
  sidebar: {
    width: '25%',
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  sidebarItem: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.md,
    borderLeftWidth: 2,
    borderLeftColor: 'transparent',
  },
  // Why: 侧栏分类图片 - 圆形，选中时加边框高亮
  sidebarImage: {
    width: 40,
    height: 40,
    borderRadius: 20,
    resizeMode: 'cover',
  },
  sidebarLabel: {
    ...typography['label-caps'],
    fontSize: 10,
    textTransform: 'uppercase',
    textAlign: 'center',
    paddingHorizontal: 4,
  },
  contentWrap: {
    flex: 1,
  },
  contentInner: {
    paddingHorizontal: spacing.md,
    // Why: paddingBottom 改运行时 bottomReserve 注入（home.tsx 同款对齐 20261116）——
    //   静态 96px 不够覆盖 BottomNav(56)+inset+FCB(64)，静态段也拿不到 insets
    //   （styles 静态段引 colors/useTheme 同款坑，见 client-app-styles-static-color-trap）
  },
  subGrid: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: 5,
    marginBottom: 0,
    paddingVertical: spacing.sm,
  },
  // V14：圆对齐原型 56px（原 80 大一档），内图 56→40
  subItem: {
    alignItems: 'center',
    gap: spacing.sm,
    // F1：恢复固定列宽（P5 优化原型 .sub-item{width:64px}）——无固定宽时长 label 会把 item 拉宽，外圆不再居中
    width: 64,
  },
  subIcon: {
    // F1 注释订正：56 外圆出自 P5 优化原型 .sub-circle{width:56px;height:56px;border:1px solid var(--outline-v);background:var(--surface-ch)}
    //   （审查 F1 误比原始原型 80/56——对照基准以优化原型为准，同 D-V4 轮播 380px 先例）
    width: 56,
    height: 56,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  subImage: {
    // F1 注释订正：40 内图同为优化原型 .sub-circle img{width:40px;height:40px}
    width: 40,
    height: 40,
    borderRadius: 999,
    resizeMode: 'contain',
  },
  subLabel: {
    ...typography['label-caps'],
    fontSize: 10,
    textAlign: 'center',
  },
  // P5 U4 筛选栏 - 右对齐纯文字（无按钮形态），3 chip
  filterBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.md,
    marginTop: 10,
    marginBottom: 5,
  },
  filterChip: {},
  filterPrice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  filterText: {
    ...typography['label-caps'],
    fontSize: 12,
  },
  hotHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  hotTitle: {
    ...typography['label-caps'],
  },
  hotLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  // Why: §9-2 横向化 - 纵向列表
  hotListColumn: {
    gap: spacing.md,
  },
  viewAllBtn: {
    width: '100%',
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.sm,
  },
  viewAllText: {
    ...typography['label-caps'],
    fontWeight: '700',
  },
  // Skeleton styles
  skelSubGrid: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  skelSubItem: {
    alignItems: 'center',
  },
  skelHotGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -spacing.md / 2,
  },
  skelHotCard: {
    width: '50%',
    paddingHorizontal: spacing.md / 2,
    marginBottom: spacing.md,
    gap: 4,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
