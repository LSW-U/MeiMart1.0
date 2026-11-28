// ProductListPage — 商品列表（§9-3 统一为 HorizontalProductCard 纵向列）
import { useCallback } from 'react';
import { StyleSheet, View, Text, Pressable, ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeBack } from '@/hooks/useSafeBack';
import { useTheme, spacing, layout, typography } from '@/theme';
import { SafeAreaWrapper } from '@/components/layout/SafeAreaWrapper';
import { StatusBarConfig } from '@/components/layout/StatusBar';
import { EmptyState } from '@/components/feedback/EmptyState';
import { PageSkeleton } from '@/components/feedback/PageSkeleton/PageSkeleton';
import { ErrorState } from '@/components/feedback/ErrorState';
import { TaisPattern } from '@/components/cultural/TaisPattern';
import { Icon } from '@/components/ui/Icon';
import { HorizontalProductCard } from '@/components/business/HorizontalProductCard/HorizontalProductCard';
import { useCategories } from '@/services/queries/useCatalog';
import { useProductsByCategory, useProducts } from '@/services/queries/useProducts';
import { useAddToCart } from '@/services/queries/useCart';
import { useLocalizer } from '@/i18n';
import { toast } from '@/store/toastStore';
import { getApiErrorMessage } from '@/utils/error';
import { resolveBadges } from '@/utils/resolveBadges';
import type { Product } from '@/types';

// "All" 分类标签（点击去掉 URL category 参数，显示全部商品）
// sentinel 常量：内部逻辑匹配用（switchCategory/active），不直接显示
//   显示/a11y 时走 t('common.all')；用 '__ALL__' 避免与真实分类名冲突
const ALL_CATEGORY = '__ALL__';
// 批1 D2：分类 pill active（底 :178 colors.primary token）/ Header（底 :230 colors.primary token）
//   → 字色走 colors['on-primary']（原 ON_PRIMARY 固定白定义删除；headerTitle 静态段 :283 渲染期 inline 注入）

export default function ProductListPage() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { category } = useLocalSearchParams<{ category?: string }>();
  const { data: categories } = useCategories();
  // Why: P9 - 页面定位是「Local Bestsellers 榜单页」，标题恒定；分类是子筛选（active pill 表明当前分类）
  const headerTitle = t('product.localBestsellers');

  // Why: URL 有 category -> 按 category 过滤；无 -> 拿全部
  const byCategoryQuery = useProductsByCategory(category);
  const allQuery = useProducts();
  const products = category ? byCategoryQuery.data : allQuery.data;
  const isLoading = category ? byCategoryQuery.isLoading : allQuery.isLoading;
  const isError = category ? byCategoryQuery.isError : allQuery.isError;
  // Why: P0 修复 - 排行榜加购按钮之前是 View 不可点击，接 useAddToCart 让加购可用
  // Why: 批3 A7 —— HorizontalProductCard 为 React.memo，回调 useCallback 稳定引用
  const addMutation = useAddToCart();
  const handleAdd = useCallback(
    // 第四轮批4 P3：等加购结果再 toast（mutate 回调 onSuccess/onError）——
    // 原实现 mutate() 后立即 toast，库存校验（SOLD_OUT/STOCK_EXCEEDED）失败也弹「已加购」假成功。
    // 错误文案映射对齐 favorites.tsx handleQuickAdd 先例。
    (product: Product) => {
      addMutation.mutate(
        { product, quantity: 1 },
        {
          onSuccess: () => {
            toast.success(t('product.addedToCart', { defaultValue: 'Added to cart' }));
          },
          onError: (err) => {
            const msg = err instanceof Error ? err.message : '';
            const friendly =
              msg === 'SOLD_OUT'
                ? t('product.soldOut', { defaultValue: 'Sold Out' })
                : msg === 'STOCK_EXCEEDED'
                  ? t('product.stockExceeded')
                  : getApiErrorMessage(
                      err,
                      t('product.addToCartFailed', { defaultValue: 'Failed to add to cart' }),
                    );
            toast.error(friendly);
          },
        },
      );
    },
    [addMutation, t],
  );

  // Why: 批3 P2-2 —— HPC 签名 (product)=>void，直传稳定 handler（消灭内联箭头）
  const handleCardPress = useCallback((p: Product) => router.push(`/product/${p.id}`), []);

  // Category Bar: "All" + 真实分类名
  // 原因：批1 A4 透传后 Category.name 是 LocalizableText——id 映射表保持语义稳定
  //（显示走 localize()，跳转/选中判定走 id，不再以本地化串做匹配键）
  const localize = useLocalizer();
  const categoryBar = [ALL_CATEGORY, ...(categories?.map((c) => c.id) ?? [])];
  // Why: Category Bar 点击切换 URL category（保持 URL 驱动，不引入本地 state）
  const switchCategory = (cat: string) => {
    if (cat === ALL_CATEGORY) {
      router.replace('/product/list');
      return;
    }
    const target = categories?.find((c) => c.id === cat);
    if (target) {
      router.replace({ pathname: '/product/list', params: { category: target.id } });
    }
  };

  if (isLoading) {
    return (
      <SafeAreaWrapper
        edges={['top', 'bottom']}
        style={{ backgroundColor: colors.background, flex: 1 }}
      >
        <StatusBarConfig />
        <Header title={headerTitle} />
        {/* 批2 阶段2（D8 审计）：loading 遮罩换 PageSkeleton(list)，只换组件不动结构 */}
        <PageSkeleton variant="list" rows={6} />
      </SafeAreaWrapper>
    );
  }

  if (isError) {
    return (
      <SafeAreaWrapper
        edges={['top', 'bottom']}
        style={{ backgroundColor: colors.background, flex: 1 }}
      >
        <StatusBarConfig />
        <Header title={headerTitle} />
        <ErrorState message={t('errors.products', { defaultValue: 'Failed to load products' })} />
      </SafeAreaWrapper>
    );
  }

  if (!products || products.length === 0) {
    return (
      <SafeAreaWrapper
        edges={['top', 'bottom']}
        style={{ backgroundColor: colors.background, flex: 1 }}
      >
        <StatusBarConfig />
        <Header title={headerTitle} />
        <EmptyState
          title={t('product.noProducts', { defaultValue: 'No products' })}
          description={t('product.noProductsDesc', {
            defaultValue: 'No items match this filter',
          })}
          icon="package-variant"
        />
      </SafeAreaWrapper>
    );
  }

  return (
    <SafeAreaWrapper
      edges={['top', 'bottom']}
      style={{ backgroundColor: colors.background, flex: 1 }}
    >
      <StatusBarConfig />
      <Header title={headerTitle} />

      {/* Category Bar 横滑分类 */}
      <View
        style={[
          styles.categoryBar,
          {
            backgroundColor: colors.background,
            borderBottomColor: colors['outline-variant'],
          },
        ]}
      >
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.categoryRow}>
            {categoryBar.map((cat) => {
              const active = cat === ALL_CATEGORY ? !category : cat === category;
              const label =
                cat === ALL_CATEGORY
                  ? t('common.all')
                  : localize(categories?.find((c) => c.id === cat)?.name ?? '');
              return (
                <Pressable
                  key={cat}
                  onPress={() => switchCategory(cat)}
                  style={[
                    styles.categoryPill,
                    active
                      ? { backgroundColor: colors.primary }
                      : {
                          backgroundColor: colors['surface-container-lowest'],
                          borderColor: colors.primary,
                        },
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={
                    cat === ALL_CATEGORY ? t('common.all') : t('category.chipA11y', { name: label })
                  }
                >
                  <Text
                    style={[
                      styles.categoryText,
                      { color: active ? colors['on-primary'] : colors.primary },
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* §9-3 去排名 + 统一 HorizontalProductCard（原 Top3 + Top4+ 两段合并） */}
        <View style={styles.listColumn}>
          {products.map((product) => (
            <HorizontalProductCard
              key={product.id}
              product={product}
              badge={resolveBadges(product, t)[0]}
              onPress={handleCardPress}
              onAddToCart={handleAdd}
            />
          ))}
        </View>
      </ScrollView>
    </SafeAreaWrapper>
  );
}

// Primary tais-pattern Header（HTML 第 135 行）
function Header({ title }: { title: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const handleBack = useSafeBack();
  return (
    <View style={[styles.header, { backgroundColor: colors.primary }]}>
      <View style={styles.headerPattern} pointerEvents="none">
        <TaisPattern width={390} height={56} opacity={0.1} />
      </View>
      <View style={styles.headerRow}>
        <Pressable
          onPress={handleBack}
          hitSlop={8}
          style={styles.headerBtn}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
        >
          <Icon symbol="arrow_back" size={24} color={colors['on-primary']} />
        </Pressable>
        <Text
          style={[styles.headerTitle, { color: colors['on-primary'] }]}
          accessibilityRole="header"
          numberOfLines={1}
        >
          {title}
        </Text>
        <View style={styles.headerRightPlaceholder} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 56,
    position: 'relative',
    overflow: 'hidden',
    paddingHorizontal: layout['container-margin'],
    justifyContent: 'center',
  },
  headerPattern: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    ...typography.h3,
    flex: 1,
    textAlign: 'center',
    // 批1 D2：header token 底→字跟底走（渲染期 :242 inline 注入）
    fontWeight: '600',
  },
  headerRightPlaceholder: {
    width: 40,
  },
  categoryBar: {
    paddingVertical: spacing.sm,
    paddingHorizontal: layout['container-margin'],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  categoryRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  categoryPill: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: 999,
    borderWidth: 1,
  },
  categoryText: {
    ...typography['label-caps'],
    fontSize: 12,
  },
  // Why: §9-3 - 商品列表纵向列（替 topThreeWrap + restWrap 分段）
  listColumn: {
    gap: spacing.md,
  },
  scrollContent: {
    padding: layout['container-margin'],
    paddingBottom: spacing.xxl * 2,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
