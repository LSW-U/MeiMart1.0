// SearchPage — 还原自 SearchPage.html（337 行）
// HTML → RN 行数比：337 → ~390（含样式）
// 满足 CLAUDE.md 规则 #28 的 30% 门槛（实际 116%）
// Fix-10: 重建 5 个缺失模块（Primary Header / Filter Tags / Recent / Popular / Recommended）
import { useCallback, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, Text, Pressable, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { useSafeBack } from '@/hooks/useSafeBack';
import { useBottomReserve } from '@/hooks/useBottomReserve';
import { useTheme, spacing, layout, typography } from '@/theme';
import { SafeAreaWrapper } from '@/components/layout/SafeAreaWrapper';
import { StatusBarConfig } from '@/components/layout/StatusBar';
import { SearchBar } from '@/components/business/SearchBar';
// Why: P7 §2.4 R1 - Recommended 统一用 MasonryProductCard（与首页同一组件），删旧 ProductCard
import { MasonryProductCard } from '@/components/business/MasonryProductCard/MasonryProductCard';
import { resolveBadges } from '@/utils/resolveBadges';
import { shouldSuggest } from '@/utils/searchSuggestGate';
import { TaisPattern } from '@/components/cultural/TaisPattern';
import { Icon } from '@/components/ui/Icon';
import { CartIconButton } from '@/components/business/CartIconButton/CartIconButton';
// 20261112 拍板：搜索页底部悬浮购物车条（与 categories 同款）
import {
  FloatingCartBar,
  type FloatingCartBarRef,
} from '@/components/business/FloatingCartBar/FloatingCartBar';
import { useRecommendationsInfinite } from '@/services/queries/useProducts';
import { splitMasonryBalanced } from '@/utils/splitMasonryBalanced';
import { useSearchHot } from '@/services/queries/useSearchHot';
// C方案（搜索预览）：联想双 hook + 面板组件 + debounce
import { useSearchSuggest } from '@/services/queries/useSearchSuggest';
import { SuggestPanel } from '@/components/business/SuggestPanel';
import { useDebounce } from '@/hooks/useDebounce';
import { useCategories } from '@/services/queries/useCatalog';
import { useAddToCart, useCart } from '@/services/queries/useCart';
import { toast } from '@/store/toastStore';
import { useRecentSearches } from '@/hooks/useRecentSearches';
import type { Product } from '@/types';
import { useTranslation } from 'react-i18next';
import { useLocalizer } from '@/i18n';

// 批1 D2：header（:271 headerBg 底 colors.primary token）/ Filter Tag active（:342 底 colors.primary token）
//   → 消费点字色走 colors['on-primary']（原 ON_PRIMARY 固定白定义删除）
//   热搜榜 rank1/2（:194/:195 底 = colors.primary/primary-container token）→ fg 同走 colors['on-primary']
//   rank3 ON_AMBER（D3，底 = colors.cultural.amber 固定文化色）保留黑字不动 —— 上报项：rank1/2 底为 token，
//     与原「dark 不变」注释口径不符，按 D2 ① 替换后 rank3 例外口径与 rank1/2 不再同批，已上报。
// Why: 金底黑字固定（热搜榜 rank 3 amber 底），dark 不变（同 home.tsx ON_AMBER 模式）
const ON_AMBER = '#000000';

// P1-17：搜索 header 高度单源（headerWrap/headerBg/TaisPattern/suggestWrap 四点耦合，原 90 魔法数四处复制）
// 20261111 用户拍板（方案B）：90 → 64 对齐 results 页红带口径（搜索栏上下各 8px = spacing.sm，
//   红带 48+8+8=64，与 results.tsx Header 一致）；原 90 是 (90-56)/2=17px 留白偏厚
const SEARCH_HEADER_H = 64;

// Why: P3 联调（2026-07-31）- 热搜榜接后端 GET /client/search/hot，删 POPULAR_SEARCHES 写死 + fallbackSales 派生
//   后端返 { word, searchCount }[]，rank=idx+1，heat=searchCount 格式化，word 是实际词非 i18n key

// Why: RECENT_SEARCHES 删 - Commit 3 接 useRecentSearches hook（AsyncStorage 持久化）
// Why: FILTER_TAGS 删 - 改 useCategories() 动态分类（P7 I7）

// Why: 推荐商品改用 useProducts 真实数据（避免 mock id 'rec-*' 跳转详情 404）
// Why: P7 §2.4 R4 - badge 改 resolveBadges 派生（删 getRecommendBadge 轮转）

export default function SearchIndexPage() {
  const handleBack = useSafeBack();
  // 底部留白：根 stack 页无 BottomNav，但挂 FloatingCartBar(64)——useBottomReserve 收敛（20261116）
  const bottomReserve = useBottomReserve({ withoutNav: true, withCartBar: true });
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  // 方案 C：滚动收悬浮条面板——ref 命令式，8px 阈值把关（区分点击残留 vs 主动滑动）
  const fcbRef = useRef<FloatingCartBarRef>(null);
  const lastScrollY = useRef(0);
  const handleContentScroll = useCallback((y: number) => {
    if (Math.abs(y - lastScrollY.current) > 8) fcbRef.current?.dismissPanel();
    lastScrollY.current = y;
  }, []);
  // C方案 §4.1/§4.5 - suggestOpen 控制面板显隐（失焦收起），debounce 300ms 防抖
  const [suggestOpen, setSuggestOpen] = useState(true);
  const debouncedQuery = useDebounce(query, 300);
  // 联想门槛单源 shouldSuggest（2026-11-04：CJK 单字放行，'米' 不再被 length>=2 误拦）
  const showSuggest = suggestOpen && shouldSuggest(query);
  // Why: P7 I7 - Filter Tags 改 useCategories() 动态分类，首项 "All"（t('common.all')）
  // 原因：批1 A4 透传后 name 是 LocalizableText——tag 用 id 作 key/匹配键，显示走 localize()
  const localize = useLocalizer();
  const { data: categories } = useCategories();
  const filterTags = ['__ALL__', ...(categories?.map((c) => c.id) ?? [])];
  const [activeTag, setActiveTag] = useState('__ALL__');
  // Why: P7 F1 - Recent Searches AsyncStorage 持久化（useRecentSearches hook，最多 10 条去重最新在前）
  const { recentSearches, addRecent, removeRecent, clearRecent } = useRecentSearches();
  // Why: P7 §2.4 - Recommended 加购（MasonryProductCard onAddToCart，同 home.tsx 模式）
  const addToCartMutation = useAddToCart();
  // P8 复刻 results 顶部：购物车角标接真实数量（白底红字，同 results）
  const { data: cart } = useCart();
  const cartCount = cart?.totalItems ?? 0;
  // Why: 用真实商品替换 mock rec-* id，避免 router.push('/product/rec-1') 跳转后 404
  // 20261105 拍板：推荐区限 5 条 + 换一批——复用 home 的 useRecommendationsInfinite 模式
  //   （baseOffset/cycle 双 state + 短批探底回绕 + cycle++ 无条件换 key 堵缓存复用口）；
  //   原 useProducts 全量渲染（70 条）废弃。SEARCH_RECOMMEND_LIMIT=5 满足 3-5 条约束，
  //   5 条分两列（3+2）错落比 3/4 条视觉更好。
  const SEARCH_RECOMMEND_LIMIT = 5;
  const [recommendBaseOffset, setRecommendBaseOffset] = useState(0);
  const [recommendCycle, setRecommendCycle] = useState(0);
  const { data: recommendPages, isFetching: isFetchingRecommend } = useRecommendationsInfinite({
    limit: SEARCH_RECOMMEND_LIMIT,
    baseOffset: recommendBaseOffset,
    cycle: recommendCycle,
  });
  const recommendList = useMemo(() => {
    const pages = recommendPages?.pages ?? [];
    return pages.length > 0 ? pages[pages.length - 1] : [];
  }, [recommendPages]);
  // 短批探池终点（home.tsx 同款）：某批 < limit 说明池到头，记 poolEnd 供回绕判定
  const recommendPoolEnd = useMemo(() => {
    const pages = recommendPages?.pages ?? [];
    if (pages.length === 0) return null;
    const last = pages[pages.length - 1];
    if (last.length >= SEARCH_RECOMMEND_LIMIT) return null;
    return recommendBaseOffset + (pages.length - 1) * SEARCH_RECOMMEND_LIMIT + last.length;
  }, [recommendPages, recommendBaseOffset]);
  // Why: cycle++ 无条件换全新 queryKey（home 方案A 实证：沿用同 key 在 staleTime 内命中
  //   旧缓存导致「换一批收不回去」）；baseOffset += limit，next ≥ poolEnd 回绕 0
  const handleRecommendChangeBatch = useCallback(() => {
    if (!isFetchingRecommend) {
      setRecommendCycle((c) => c + 1);
      setRecommendBaseOffset((prev) => {
        const next = prev + SEARCH_RECOMMEND_LIMIT;
        if (recommendPoolEnd != null && next >= recommendPoolEnd) {
          return 0;
        }
        return next;
      });
    }
  }, [isFetchingRecommend, recommendPoolEnd]);
  // 20261105 空批回绕（渲染期 setState，[id].tsx:150 先例模式，非 effect）：limit 整除池长时
  //   （池 70 / limit 5 = 14 批）末批仍满页 → poolEnd 记不到 → 再换一批 offset 越界返空批 →
  //   推荐区闪空（「点到最后推荐全消失」实证）。空批落地时自动回绕 baseOffset=0 + cycle++
  //   一次性修正；prev 值比对防循环（回绕后末批非空不再触发）。
  // Why: 20261105 审查 P2-1——回绕时 prev 必须清回 null 而非留存当前 offset：整除场景
  //   poolEnd 每圈都探不到，第二圈同 offset 再踩空批时 prev(70)===offset(70) 会使守卫
  //   失效二次闪空。清 null 后守卫每圈重新生效（回绕后 data 变 undefined 不会连环触发）。
  const [prevEmptyBatchOffset, setPrevEmptyBatchOffset] = useState<number | null>(null);
  const lastBatch = recommendPages?.pages?.[recommendPages.pages.length - 1];
  if (
    recommendBaseOffset > 0 &&
    lastBatch != null &&
    lastBatch.length === 0 &&
    !isFetchingRecommend
  ) {
    if (prevEmptyBatchOffset !== recommendBaseOffset) {
      setPrevEmptyBatchOffset(null);
      setRecommendBaseOffset(0);
      setRecommendCycle((c) => c + 1);
    }
  }
  // Why: 20261023 方案A——奇偶分列改累计高度均衡分列（home/results 同款 splitMasonryBalanced）
  const [masonryCol1, masonryCol2] = useMemo(
    () => splitMasonryBalanced(recommendList),
    [recommendList],
  );
  // Why: P3 - 热搜榜接后端 GET /client/search/hot（real 数据，rank=idx+1，heat=searchCount）
  //   后端已按 searchCount 降序返（PINNED 前置 + BLOCKED 剔除 + MANUAL 兜底），前端不再派生
  const { data: hotList } = useSearchHot();
  const popularWithHeat = (hotList ?? []).map((item) => ({
    id: item.word,
    label: item.word,
    heat:
      item.searchCount >= 1000 ? `${(item.searchCount / 1000).toFixed(1)}k` : `${item.searchCount}`,
  }));
  // C方案 §4.2 - 词联想（接 debouncedQuery，非 raw query；showSuggest 控制 enabled）
  // 产品拍板 2026-11-04：联想只留词——商品联想 hook（useSearchProductsSuggest）摘除，
  //   省一次 keystroke 白打的 /search?pageSize=3 ILIKE 查询；恢复混合模式见 SuggestPanel.showProducts
  const { data: suggestWords, isLoading: isWordsLoading } = useSearchSuggest(
    debouncedQuery,
    showSuggest,
  );
  const isProductsLoading = false;
  // Why: 两都 loading 且无 keepPreviousData 才显加载态（方案 §4.5）
  // Why: 长度先解构到独立变量——v5 UseQueryResult 的 data 与 isLoading 是 discriminated 字段，
  //   在 `isWordsLoading && suggestWords?.length` 链中 tsc 会把 data narrow 到 undefined→never，
  //   先取 length 到 const number 再进 && 链可避开 correlated narrowing
  const wordsLen = suggestWords?.length ?? 0;
  // 产品拍板 2026-11-04：商品区关闭，productsLen 恒 0（isSuggestLoading 公式保留结构，回开时填回）
  const productsLen = 0;
  const isSuggestLoading =
    // P3-2 审查登记（20261105）：isProductsLoading 恒 false → 整式当前恒 false（加载态死路）；
    //   商品联想回开时此式即恢复生效。
    isWordsLoading && isProductsLoading && wordsLen === 0 && productsLen === 0;
  // C方案 §7.4 - 空态 fallback 复用 hotList（slice 3 作 chips 补位）
  const hotFallback = (hotList ?? [])
    .slice(0, 3)
    .map((item) => ({ word: item.word, searchCount: item.searchCount }));
  // Why: P7 决策 3-B - 热搜榜排名配色（1 红 / 2 中红 / 3 金 / 4+ 灰，对齐 HTML 原型 .hot-num.n1-n5）
  const rankColors = [
    { bg: colors.primary, fg: colors['on-primary'] },
    { bg: colors['primary-container'], fg: colors['on-primary'] },
    { bg: colors.cultural.amber, fg: ON_AMBER },
    { bg: colors['secondary-container'], fg: colors['on-secondary-container'] },
  ];
  const getRankColor = (rank: number) => rankColors[Math.min(rank - 1, rankColors.length - 1)];

  const onSubmitSearch = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) {
      // C方案 §7.5 - 空 query 提交：收起面板 + Toast 提示（不静默失败）
      setSuggestOpen(false);
      toast.info(t('search.emptyKeyword'));
      return;
    }
    // Why: P7 F1 - 搜索提交时记录到 Recent（AsyncStorage 持久化）
    addRecent(trimmed);
    // Why: 20261105 验收修复——提交后必须收起面板。收起唯一另一路径是 onBlur，但 web 端
    //   router.push 跳转不触发 input blur（headless 实证：点联想词跳 results 后 SuggestPanel
    //   仍 zIndex:10 叠在结果页上）；expo-router 栈式导航下本页不卸载，必须显式关。
    setSuggestOpen(false);
    router.push({ pathname: '/search/results', params: { q: trimmed } });
  };

  // Filter Tags 联动（2026-11-05 拍板方案A；P3-2 审查 20261105 修订为词+分类组合保留）：
  //   分类胶囊跳结果页带 categoryId + 当前输入词（query 非空时组合 AND 过滤——后端
  //   listProducts categoryId 与 keyword ILIKE 独立条件天然 AND；空词则纯分类浏览，
  //   recordSearch 有 if(kw) 守卫不记热搜）。__ALL__ 清除分类过滤（词仍保留）。
  // 20261105 拍板（2A）：分类胶囊跳转带 preset=分类展示名——结果页搜索框回填该词方便改；
  //   params.q 语义不动（q 仍是真实搜索词，空就是空），preset 只做框内回填展示，
  //   不进 keyword/结果计数/热搜记账（防把分类名误当 keyword 再搜污染数据）。
  const onPressFilterTag = (tag: string) => {
    setActiveTag(tag);
    const q = query.trim();
    router.push({
      pathname: '/search/results',
      params: {
        q,
        ...(tag !== '__ALL__' && {
          categoryId: tag,
          preset: localize(categories?.find((c) => c.id === tag)?.name ?? ''),
        }),
      },
    });
  };

  // Why: P7 §2.4 - Recommended 加购（同 home.tsx handleBuyAgainAddToCart）
  // Why: 批3 P2-2 —— 卡片签名 (product)=>void，回调 useCallback 直传（消灭内联箭头）
  const handleAddToCart = useCallback(
    (item: Product) => {
      addToCartMutation.mutate(
        { product: item, quantity: 1 },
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
  const handleCardPress = useCallback((p: Product) => router.push(`/product/${p.id}`), []);

  return (
    <SafeAreaWrapper edges={['top']} style={{ backgroundColor: colors.primary, flex: 1 }}>
      <StatusBarConfig />
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.background }}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomReserve }]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={({ nativeEvent }) => handleContentScroll(nativeEvent.contentOffset.y)}
      >
        {/* Primary Header — 176px + uma-lulik-curve 锯齿底边 */}
        <View style={styles.headerWrap}>
          {/* 底色块（被锯齿底边裁掉下半部分形成 zigzag） */}
          <View style={[styles.headerBg, { backgroundColor: colors.primary }]}>
            <View style={styles.headerPattern} pointerEvents="none">
              <TaisPattern width={390} height={SEARCH_HEADER_H} opacity={0.2} />
            </View>
          </View>
          <View style={styles.headerContent}>
            {/* Why: P7 用户要求 - 同其他页面顶部样式：arrow + SearchBar + 右图标同行（去标题） */}
            <View style={styles.toolbar}>
              <Pressable
                onPress={handleBack}
                hitSlop={8}
                style={styles.toolbarBtn}
                accessibilityRole="button"
                accessibilityLabel={t('common.goBack')}
              >
                <Icon symbol="arrow_back" size={24} color={colors['on-primary']} />
              </Pressable>
              <View style={styles.searchBarInline}>
                <SearchBar
                  value={query}
                  onChange={(q) => {
                    setQuery(q);
                    // C方案 §4.5 - 输入时重新打开面板（onBlur 延迟收起后重新输入需重开）
                    setSuggestOpen(true);
                  }}
                  onBlur={() => {
                    // C方案 §4.5 - 失焦延迟 200ms 收起（让 SuggestPanel 项 onPress 先触发跳转，
                    //   避免 onBlur 同步卸载面板导致 onPress 丢失；RN 无 click-outside 时序兜底）
                    setTimeout(() => setSuggestOpen(false), 200);
                  }}
                  autoFocus
                  variant="card"
                  showMic
                  placeholder={t('common.search')}
                  onSubmit={onSubmitSearch}
                />
              </View>
              <View style={styles.toolbarRight}>
                {/* P8 复刻 results 顶部：删客服，只留购物车——P1-21 收敛 CartIconButton（error 红角标） */}
                <CartIconButton
                  count={cartCount}
                  iconColor={colors['on-primary']}
                  onPress={() => router.push('/cart')}
                  accessibilityLabel={t('cart.a11y.itemCount', { count: cartCount })}
                  style={styles.toolbarBtn}
                  hitSlop={8}
                  badgeStyle={styles.cartBadge}
                />
              </View>
            </View>
          </View>
        </View>

        {/* Filter Tags 横滑 - C方案 §4.6: showSuggest 时隐藏（联想面板独占） */}
        {!showSuggest && (
          <View style={styles.filterTagsWrap}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.filterTagsRow}>
                {filterTags.map((tag) => {
                  const active = tag === activeTag;
                  const label =
                    tag === '__ALL__'
                      ? t('common.all')
                      : localize(categories?.find((c) => c.id === tag)?.name ?? '');
                  return (
                    <Pressable
                      key={tag}
                      onPress={() => onPressFilterTag(tag)}
                      style={[
                        styles.filterTag,
                        active
                          ? { backgroundColor: colors.primary, borderColor: colors.primary }
                          : {
                              // Why: C1 胶囊化 - surface-container-high 底 + transparent 描边（无 rgba）
                              backgroundColor: colors['surface-container-high'],
                              borderColor: 'transparent',
                            },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={t('search.a11y.filterTag', { tag: label })}
                      accessibilityState={{ selected: active }}
                    >
                      <Text
                        style={[
                          styles.filterTagText,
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
        )}

        {/* Recent Searches（P7 F1: AsyncStorage 持久化 + 流式 chip，空时隐藏整块） */}
        {!showSuggest && recentSearches.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors['on-surface'] }]}>
                {t('search.recent')}
              </Text>
              <Pressable
                onPress={clearRecent}
                accessibilityRole="button"
                accessibilityLabel={t('search.clearAll')}
              >
                <Text style={[styles.clearAllText, { color: colors.primary }]}>
                  {t('search.clearAll')}
                </Text>
              </Pressable>
            </View>
            <View style={styles.recentChips}>
              {recentSearches.map((item) => (
                // Why: Web 端 Pressable 渲染 <button>，HTML 禁止 button 嵌套 button（hydration error）。
                //   改平级 Pressable（文字点击搜索 + close 点击删除），外层 View 容器不点击
                <View key={item} style={styles.recentChip}>
                  <Pressable
                    onPress={() => onSubmitSearch(item)}
                    style={({ pressed }) => [
                      styles.recentChipTextWrap,
                      pressed && styles.chipPressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={t('search.searchTerm', { term: item })}
                  >
                    <Text
                      style={[styles.recentChipText, { color: colors['on-surface-variant'] }]}
                      numberOfLines={1}
                    >
                      {item}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => removeRecent(item)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={t('search.a11y.removeRecent', { term: item })}
                  >
                    {/* 原因：on-sv 暖灰 close 图标，dark 不变（方案 §2.3 F1 流式 chip） */}
                    <Icon symbol="close" size={12} color={colors['on-surface-variant']} />
                  </Pressable>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Popular Searches 热搜榜（P7 决策 3-B）- 空数据时隐藏整块（跟 Recent 区一致） */}
        {!showSuggest && popularWithHeat.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors['on-surface'] }]}>
              {t('search.popular')}
            </Text>
            <View style={styles.hotList}>
              {popularWithHeat.map((item, idx) => {
                const rank = idx + 1;
                const label = item.label;
                const rankColor = getRankColor(rank);
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => onSubmitSearch(label)}
                    style={({ pressed }) => [
                      styles.hotRank,
                      { backgroundColor: colors['surface-container-low'] },
                      pressed && { opacity: 0.7 },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={t('search.searchTerm', { term: label })}
                  >
                    <View style={[styles.hotNum, { backgroundColor: rankColor.bg }]}>
                      <Text style={[styles.hotNumText, { color: rankColor.fg }]}>{rank}</Text>
                    </View>
                    <Text
                      style={[styles.hotWord, { color: colors['on-surface'] }]}
                      numberOfLines={1}
                    >
                      {label}
                    </Text>
                    <View
                      style={[styles.hotTag, { backgroundColor: colors['surface-container-high'] }]}
                    >
                      <Icon symbol="trending_up" size={10} color={colors.primary} />
                      <Text style={[styles.hotTagText, { color: colors.primary }]}>
                        {item.heat}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {/* Recommended for You（P7 §2.4: MasonryProductCard 两列瀑布流，与首页统一）- C方案 §4.6: showSuggest 时隐藏 */}
        {!showSuggest && (
          <View style={styles.section}>
            {/* 标题行 + 换一批按钮（home.tsx 同款 UI：refresh 图标 + isFetching 防连点） */}
            <View style={styles.recommendHeaderRow}>
              <Text style={[styles.sectionTitle, { color: colors['on-surface'] }]}>
                {t('search.recommended')}
              </Text>
              {recommendList.length > 0 && (
                <Pressable
                  testID="search-recommend-change-batch"
                  onPress={handleRecommendChangeBatch}
                  disabled={isFetchingRecommend}
                  style={({ pressed }) => [styles.changeBatchBtn, pressed && { opacity: 0.7 }]}
                  accessibilityRole="button"
                  accessibilityLabel={t('home.changeBatch')}
                >
                  <Icon
                    symbol="refresh"
                    size={16}
                    color={isFetchingRecommend ? colors.outline : colors.primary}
                  />
                  <Text
                    style={[
                      styles.changeBatchText,
                      { color: isFetchingRecommend ? colors.outline : colors.primary },
                    ]}
                  >
                    {t('home.changeBatch')}
                  </Text>
                </Pressable>
              )}
            </View>
            {recommendList.length > 0 && (
              <View style={styles.masonryRow}>
                <View style={styles.masonryCol}>
                  {masonryCol1.map((product) => (
                    <MasonryProductCard
                      key={product.id}
                      product={product}
                      badge={resolveBadges(product, t)[0]}
                      onPress={handleCardPress}
                      onAddToCart={handleAddToCart}
                    />
                  ))}
                </View>
                <View style={styles.masonryCol}>
                  {masonryCol2.map((product) => (
                    <MasonryProductCard
                      key={product.id}
                      product={product}
                      badge={resolveBadges(product, t)[0]}
                      onPress={handleCardPress}
                      onAddToCart={handleAddToCart}
                    />
                  ))}
                </View>
              </View>
            )}
          </View>
        )}
      </ScrollView>
      {/* C方案 §4.4 - SuggestPanel 挂 ScrollView 同级 absolute（top:SEARCH_HEADER_H=headerWrap 高度），不随滚动 */}
      {showSuggest && (
        <View style={styles.suggestWrap} pointerEvents="box-none">
          <SuggestPanel
            words={suggestWords ?? []}
            products={[]}
            showProducts={false}
            query={query}
            isLoading={isSuggestLoading}
            hotFallback={hotFallback}
            onWordPress={(w) => onSubmitSearch(w)}
            onProductPress={(p) => router.push(`/product/${p.id}`)}
            onHotFallbackPress={(w) => onSubmitSearch(w)}
          />
        </View>
      )}
      {/* 20261112 拍板：悬浮购物车条与 categories 同款（空车隐藏；组件自取 useCart）。
          Why: 挂 SafeAreaWrapper 直下（ScrollView 同级）——absolute bottom:0 参照 wrapper
          底边，搜索页无 BottomNav，即窗口底。suggestWrap zIndex:10 悬浮其上不冲突。 */}
      <FloatingCartBar ref={fcbRef} onPress={() => router.push('/cart')} />
    </SafeAreaWrapper>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    // 底部留白运行时注入（useBottomReserve=手势条inset+8+FCB 64；20261116 收敛，
    //   原静态 xxl*2+64=160px 偏大且不兜 inset）
  },
  headerWrap: {
    position: 'relative',
    height: SEARCH_HEADER_H,
    overflow: 'hidden',
  },
  headerBg: {
    // Why: 改 relative（原 absolute）-- TaisPattern 的 absolute container 在 absolute parent 内 right:0 解析异常（左半边塌缩）。
    //   对齐 PrimaryHeader 的 relative header，让 TaisPattern 全宽撑满
    position: 'relative',
    height: SEARCH_HEADER_H,
    overflow: 'hidden',
  },
  headerPattern: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  headerContent: {
    // Why: 改 absoluteFill（原 flex 1）-- headerBg relative 占满 headerWrap 后 flex 1 无空间，改 absolute 覆盖上层
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: layout['container-margin'],
    // Why: toolbar 垂直居中（替代 paddingTop，避免内容偏上）
    justifyContent: 'center',
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    // Why: P7 - arrow + SearchBar(flex:1) + 右图标同行（去标题，同 PrimaryHeader 风格）
    gap: spacing.sm,
    height: 48,
  },
  // Why: SearchBar 占满中间（arrow 与右图标之间）
  searchBarInline: {
    flex: 1,
  },
  toolbarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  toolbarBtn: {
    position: 'relative',
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // P0-6：角标本体走 Badge（error 底 + on-primary 字），这里只留定位（原白底红字红边形态废弃）
  cartBadge: {
    position: 'absolute',
    top: 4,
    right: 2,
    zIndex: 10,
  },
  filterTagsWrap: {
    paddingTop: spacing.lg,
  },
  filterTagsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: layout['container-margin'],
  },
  filterTag: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterTagText: {
    ...typography['label-caps'],
    fontSize: 12,
  },
  section: {
    paddingHorizontal: layout['container-margin'],
    marginTop: spacing.xl,
    gap: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    ...typography.h3,
    fontWeight: '600',
  },
  // 20261105 推荐区标题行 + 换一批按钮（home.tsx changeBatchBtn 同款规格）
  recommendHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  changeBatchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  changeBatchText: {
    fontSize: 13,
    fontWeight: '600',
  },
  clearAllText: {
    ...typography['label-caps'],
    fontSize: 12,
    letterSpacing: 0.5,
  },
  // Why: P7 F1 - Recent 流式 chip（flex-wrap 自动换行，无背景无边框，纯文字 on-sv + close 12px）
  recentChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  recentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  // Why: 文字 Pressable（点击搜索），Web 端渲染 <button> 不可嵌套，故与 close 平级
  recentChipTextWrap: {
    paddingVertical: 2,
  },
  // Why: 流式 chip 按压 scale(.92) 触觉反馈（对齐原型 .recent-chip:active）
  chipPressed: { transform: [{ scale: 0.92 }] },
  recentChipText: {
    ...typography['body-sm'],
    fontWeight: '500',
    fontSize: 13,
  },
  // Why: P7 决策 3-B - 热搜榜样式（每行 rank + word + heat tag，对齐 HTML 原型 .hot-rank/.hot-num/.hot-tag）
  hotList: {
    gap: spacing.sm,
  },
  hotRank: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
  },
  hotNum: {
    width: 22,
    height: 22,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hotNumText: {
    fontSize: 11,
    fontWeight: '800',
  },
  hotWord: {
    ...typography['body-sm'],
    fontWeight: '600',
    fontSize: 13,
    flex: 1,
  },
  hotTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  hotTagText: {
    fontSize: 9,
    fontWeight: '600',
  },
  // Why: P7 §2.4 R2 - 两列瀑布流（同 home.tsx masonryRow/masonryCol）
  masonryRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  masonryCol: {
    flex: 1,
    gap: spacing.md,
  },
  // C方案 §4.4 - SuggestPanel 定位锚点：ScrollView 同级 absolute，top:SEARCH_HEADER_H=headerWrap 高度
  suggestWrap: {
    position: 'absolute',
    top: SEARCH_HEADER_H,
    left: layout['container-margin'],
    right: layout['container-margin'],
    zIndex: 10,
  },
});
