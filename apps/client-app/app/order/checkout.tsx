import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  Pressable,
  Alert,
  ActivityIndicator,
  Platform,
  TextInput,
} from 'react-native';
import { useRef, useEffect, useMemo, useState } from 'react';
import { router } from 'expo-router';
import { useSafeBack } from '@/hooks/useSafeBack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useLocalizer } from '@/i18n';
import { useTheme, spacing, layout, typography, borderRadius, shadowPresets } from '@/theme';
import { SafeAreaWrapper } from '@/components/layout/SafeAreaWrapper';
import { PrimaryHeader } from '@/components/layout/PrimaryHeader';
import { toast } from '@/store/toastStore';
import { productApi } from '@/services/products';
import { isMockMode } from '@/services/api';
import { businessError } from '@/services/cart';
import { StatusBarConfig } from '@/components/layout/StatusBar';
import { ErrorState } from '@/components/feedback/ErrorState';
import { Icon } from '@/components/ui/Icon';
import { SafeImage } from '@/components/ui/SafeImage/SafeImage';
import { CouponPicker } from '@/components/business/CouponPicker/CouponPicker';
import { CheckoutAddressModal } from '@/components/business/CheckoutAddressModal/CheckoutAddressModal';
import {
  useCart,
  useCheckoutPreview,
  useClearCart,
  useToggleCartItems,
} from '@/services/queries/useCart';
import { useAddresses } from '@/services/queries/useAddress';
import { useAddressSelectionStore } from '@/store/addressSelectionStore';
import { useFrequentAddressStore, resolveSmartDefaultAddress } from '@/store/frequentAddressStore';
import { usePaymentMethods } from '@/services/queries/usePayment';
import { useProfile } from '@/services/queries/useUser';
import { getDefaultPaymentMethod } from '@/services/paymentPreference';
import { useCreateOrder } from '@/services/queries/useOrders';
import { useCoupons } from '@/services/queries/usePromotion';
import { useWeakNetworkUI } from '@/hooks/useWeakNetworkUI';
import { formatEta, formatPrice } from '@/utils/format';

// Why: mock demo 金额（与 cart 页一致）。real 模式由 useCheckoutPreview 一次拿全金额
//      —— preview.payableAmount 后端已聚合（itemsSubtotal + deliveryFee - discount，传 couponCode 时算折扣）。
//      ⚠️ checkout 券选择 Modal 无 HTML 原型（CheckoutPage.html 无券 UI），视觉参照
//      模块化处理HTML/优惠券卡片模块-优化原型.html compact-ticket（与 CouponPicker 注释同口径）。
const MOCK_DISCOUNT = 5.0;
const MOCK_DELIVERY_FEE = 0.0;

// 批1 D2：客服（PrimaryHeader rightActions，底 = colors.primary token）/ PAY 钮（底 :924 colors.primary token）
//   → 字色走 colors['on-primary']（原 ON_PRIMARY 固定白定义删除；payBtnText 静态段 :1215 渲染期 inline 注入）
// 批1：specPickerBox 分隔线语义化 → colors['outline-variant']（D9 注入，原 rgba(0,0,0,0.08) 直写；漂移调度已接受 20261128）

export default function CheckoutPage() {
  const handleBack = useSafeBack();
  const { colors } = useTheme();
  // P1-22：底栏高度实算——onLayout 实测 + safe area inset，替 scroll paddingBottom:140 魔法耦合
  const insets = useSafeAreaInsets();
  const [bottomBarH, setBottomBarH] = useState(0);
  const { t, i18n: i18nInstance } = useTranslation();
  const localize = useLocalizer();
  const { isOffline } = useWeakNetworkUI();
  const { data: cart, isLoading, isError, refetch } = useCart();
  const { data: addresses } = useAddresses();
  // Why: P16 决策 6 —— 地址列表（from='checkout' 选择模式）选中的地址优先于 isDefault，
  //      只影响本次结算会话，不改用户的默认地址数据
  const selectedAddressId = useAddressSelectionStore((s) => s.selectedId);
  // Why: 客户画像批3 B6 智能默认（2026-10-18）——地址预填加一层本地使用频次（下单成功记账），
  //   优先级 = 本次会话手选 > 本地频次最高 > isDefault > 第一条；记账只增频次不改 isDefault 数据
  const frequentCounts = useFrequentAddressStore((s) => s.counts);
  const recordOrderAddress = useFrequentAddressStore((s) => s.recordOrder);
  const { data: paymentMethods } = usePaymentMethods();
  const createOrder = useCreateOrder();
  const clearCart = useClearCart();
  // 20261114 库存感知批（拍板 乙）：提交时发现断货选中项 → 批量取消勾选（同购物车页 B 逻辑复用）
  const { mutate: toggleSoldOutMutate } = useToggleCartItems();
  const selectedItems = cart?.items.filter((i) => i.selected) ?? [];
  const defaultAddress = resolveSmartDefaultAddress(addresses, selectedAddressId, frequentCounts);
  // Why: B6 提示条件 —— 预填命中来自本地频次（非手选/非 isDefault/非第一条兜底）才显示来源提示；
  //   与 resolveSmartDefaultAddress 同判：手选优先级最高不提示，isDefault 兜底路径不提示
  const smartPrefilled =
    !selectedAddressId &&
    Boolean(
      addresses &&
      frequentCounts[defaultAddress?.id ?? ''] > 0 &&
      addresses.find((a) => a.id === defaultAddress?.id && !a.isDefault),
    );
  // Why: real 模式选券 —— selectedCouponCode 驱动 preview 重查（key 含 couponCode），后端聚合 discount
  const [selectedCouponCode, setSelectedCouponCode] = useState<string | undefined>(undefined);
  const [showCouponModal, setShowCouponModal] = useState(false);
  // 业务增强批1 5.5：页内快速新增地址 Modal（保存后自动选中，留在 checkout）
  const [addressModalVisible, setAddressModalVisible] = useState(false);
  // Why: 券列表（Modal 数据源，real + mock 都拉，mock 走 mockDb 适配）
  const { data: coupons } = useCoupons();
  // Why: real 模式按默认地址 + 选中券查运费 + 折扣聚合；mock 模式不调（enabled 内已 gate），preview 为 undefined
  const { data: preview } = useCheckoutPreview(defaultAddress?.id, selectedCouponCode);

  // 默认支付方式偏好（方案乙批2 2026-10-22：优先级链 后端偏好 > 本地缓存 > 默认 COD）。
  // 后端偏好来自 profile（useProfile，offlineFirst 缓存）；profile 无值时回退 AsyncStorage 本地缓存；
  // 都无 → 走列表 isDefault（后端 COD isDefault=true）→ 列表为空时不预选（提交 disabled，C-P1-1）
  const { data: profile } = useProfile();
  const [defaultPayCode, setDefaultPayCode] = useState<string | null>(null);
  // Why: 后端偏好优先（react-hooks/set-state-in-effect 豁免：profile 是异步外部数据源，
  // 到达后同步落定派生 state 属「派生 state 重置」官方形态；随后本地缓存为 promise 异步回调，
  // 非同步 setState）。无值（null=未设置）才读本地离线缓存。profile 未加载（undefined）时
  // 暂不落定——等 profile 到达或直接降级读本地（本地先到先显示，profile 后到覆盖）
  const profilePayCode = profile?.defaultPaymentMethod ?? null;
  const profileLoaded = profile !== undefined;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 上述豁免原因
    if (profileLoaded) setDefaultPayCode(profilePayCode);
    let cancelledLocal = false;
    getDefaultPaymentMethod()
      .then((v) => {
        if (!cancelledLocal) setDefaultPayCode((prev) => prev ?? v);
      })
      .catch(() => {});
    return () => {
      cancelledLocal = true;
    };
  }, [profilePayCode, profileLoaded]);
  // 优先级链预选（v3 §2.3）：后端偏好/本地缓存命中的渠道必须仍在列表可用集合
  // （m.available !== false）——后端偏好已被 admin 停用 → 静默降级走 isDefault/首项（默认 COD），
  // 不得预选死渠道；列表里没有该 code 同样忽略
  const preferredMethodId = useMemo(() => {
    const list = paymentMethods ?? [];
    if (defaultPayCode) {
      const hit = list.find(
        (m) => (m.code ?? m.id.toUpperCase()) === defaultPayCode && m.available !== false,
      );
      if (hit) return hit.id;
    }
    return list.find((m) => m.isDefault)?.id ?? list[0]?.id;
  }, [paymentMethods, defaultPayCode]);
  const userSelectedRef = useRef(false);
  const [selectedMethod, setSelectedMethod] = useState<string | undefined>(preferredMethodId);
  // C-P1-1: 支付方式列表异步到达后回填选中项。useState 初值只取首渲染值（那时 paymentMethods
  // 与偏好链都未就绪 → selectedMethod 多为 undefined），preferredMethodId 就绪后如用户尚未
  // 手选则选中它；用户已手选（userSelectedRef=true）不覆盖。
  // 方案乙批2：preferredMethodId 现含偏好链（后端偏好/本地缓存 → isDefault），且 profile 是
  // 异步 offlineFirst——偏好常晚于列表到达，此时 prev ?? 形态会保留首渲自动选中的 isDefault
  // 项（prev 已非空），偏好永远压不过 COD。故改为「未手选即跟随 preferredMethodId」：
  // 偏好/列表任一就绪都重设自动选中值，仅用户点选后才锁定（selectedMethod 非空不足以区分
  // 自动选中与手选，ref 哨兵可区分）。
  useEffect(() => {
    if (!preferredMethodId || userSelectedRef.current) return;
    setSelectedMethod(preferredMethodId);
    // 依赖 preferredMethodId：本地偏好/后端偏好/isDefault 项变化（列表/profile 就绪或刷新）时触发回填
  }, [preferredMethodId]);
  // Why: 防止 submit 期间重复点击（Promise.all 查 SKU 时 createOrder.isPending 还是 false）
  const [submitting, setSubmitting] = useState(false);

  // 替换品批1（2026-10-29 D9/D13）：下单替换策略 + SPECIFY 白名单选品。
  // Why: 默认 ALLOW（后端同默认）；SPECIFY 打开选品面板，从购物车商品里勾选可接受的替换品
  //（白名单 SKU 集合随单提交，后端 superRefine 强校验 SPECIFY⇒白名单非空）
  const [replacementPolicy, setReplacementPolicy] = useState<'ALLOW' | 'SPECIFY' | 'NONE'>('ALLOW');
  const [allowedSkuIds, setAllowedSkuIds] = useState<string[]>([]);
  // 订单备注（20261129 补全链路）：后端落库截断 200 字，提交时空串不传
  const [remark, setRemark] = useState('');
  // SPECIFY 切换时初始化白名单 = 当前选中项的 skuId（自身默认可替换为同 SKU 缺货时的同款是非法的，
  // 后端会拒自指；这里给用户从购物车里挑其他品的起点——默认全不选，用户至少勾一个才能提交）
  const toggleSpecPick = (skuId: string | undefined) => {
    if (!skuId) return;
    setAllowedSkuIds((prev) =>
      prev.includes(skuId) ? prev.filter((id) => id !== skuId) : [...prev, skuId],
    );
  };
  // 提交守卫：SPECIFY 必须至少勾 1 个白名单 SKU（与后端 superRefine 同口径的前置拦截）
  const specifyInvalid = replacementPolicy === 'SPECIFY' && allowedSkuIds.length === 0;

  // Why: 批B 支付枚举补位（微信支付预留）— available=false 为占位渠道（WECHAT_GLOBAL/ALIPAY_CN/
  // LOCAL_PSP），渲染到"即将上线"区且不可选中（点击提示暂未开通）；后端 createOrder 同口径拒绝（R2）。
  // available undefined 视为可用（旧 mock 数据兼容）。
  const availableMethods = (paymentMethods ?? []).filter((m) => m.available !== false);
  const comingSoonMethods = (paymentMethods ?? []).filter((m) => m.available === false);

  // Why: subtotal 用本地购物车算（line item 单价 × 数量，与商品行展示一致）。
  //      real 模式 payableAmount 后端已聚合（itemsSubtotal + deliveryFee - discount），直接用作实付；
  //      discount 用 preview.discount（传券时后端聚合）；mock/preview 未加载用 demo 常量。
  const subtotal = selectedItems.reduce((sum, i) => sum + i.product.price * i.quantity, 0);
  const deliveryFee = preview?.deliveryFee ?? (isMockMode ? MOCK_DELIVERY_FEE : 0);
  const discount = preview?.discount ?? (isMockMode ? MOCK_DISCOUNT : 0);
  const finalTotal = preview?.payableAmount ?? Math.max(0, subtotal - discount + deliveryFee);

  // Why: B9 ETA —— 后端 CheckoutPreview.estimatedDeliveryTime（按仓库+地址 PostGIS 算的预估送达）。
  //      real 模式才有（mock 不调 preview），locale 映射收口在 format.ts toIntlLocale（tet→en-US 回退）。
  const etaText = preview?.estimatedDeliveryTime
    ? formatEta(preview.estimatedDeliveryTime, i18nInstance.language)
    : null;

  // Why: 预约单标注（保证金批A T5-c / 批D D2）— preview.warehouseMatch.acceptingReservation=true
  //      表示匹配仓当前打烊，下单将走预约（scheduledFor=nextOpenAt）；nextOpenAt ISO → formatEta 本地化。
  //      批D 审查 P3-2：nextOpenAt 理论可为 null（营业时间数据异常），此时退泛化文案（checkout.acceptingReservationGeneric）
  const acceptingReservation = preview?.warehouseMatch?.acceptingReservation === true;
  const nextOpenAtText =
    acceptingReservation && preview?.warehouseMatch?.nextOpenAt
      ? formatEta(preview.warehouseMatch.nextOpenAt, i18nInstance.language)
      : null;

  if (isLoading) {
    return (
      <SafeAreaWrapper edges={['top', 'bottom']} style={{ backgroundColor: colors.background }}>
        <StatusBarConfig />
        <PrimaryHeader title={t('checkout.title')} showBack onBackPress={handleBack} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaWrapper>
    );
  }
  if (isError) {
    return (
      <SafeAreaWrapper edges={['top', 'bottom']} style={{ backgroundColor: colors.background }}>
        <StatusBarConfig />
        <PrimaryHeader title={t('checkout.title')} showBack onBackPress={handleBack} />
        <ErrorState message={t('checkout.loadError')} onRetry={() => refetch()} />
      </SafeAreaWrapper>
    );
  }

  const submit = async () => {
    // Why: 防止重复点击（async 期间按钮可能被多次触发）
    if (submitting) return;
    setSubmitting(true);
    try {
      if (isOffline) {
        // Why: Web 端 Alert 不显示，用 toast
        if (Platform.OS === 'web') {
          toast.error(t('checkout.offlineBlockDesc'));
        } else {
          Alert.alert(t('checkout.offlineBlock'), t('checkout.offlineBlockDesc'));
        }
        return;
      }
      if (selectedItems.length === 0) return;
      // C-P1-1: 未选中支付方式禁止提交——不再静默回退 COD（用户可能根本没看到 COD 选项）。
      // 提交按钮已 disabled（见底部 bar），此处守卫为兜底（Enter 触发/竞态窗口）
      if (!selectedMethod) {
        toast.error(t('checkout.selectPaymentMethod'));
        return;
      }
      if (!defaultAddress) {
        toast.error(t('checkout.selectAddress'));
        return;
      }
      // 替换品批1（D9/D13）：SPECIFY 白名单空 → 拦截（后端 superRefine 也会拒，这里前置提示）
      if (specifyInvalid) {
        toast.error(t('checkout.replacement.specifyEmpty'));
        return;
      }
      // 20261114 库存感知批（拍板 乙）：TOCTOU 窗口兜底——购物车页已自动取消断货勾选，
      // 但提交时数据可能刚变 stock=0。检测到即自动取消勾选（同购物车页 B 逻辑）+ toast，
      // 不打后端 409。mock 模式 stock 恒 undefined（mockDb 无该字段）不触发
      const soldOutSelected = selectedItems.filter((i) => i.product.stock === 0);
      if (soldOutSelected.length > 0 && !isMockMode) {
        toggleSoldOutMutate({
          itemIds: soldOutSelected.map((i) => i.id),
          selected: false,
        });
        toast.error(t('checkout.soldOutBlock'));
        return;
      }
      // C-P2-9: 后端 createOrder 期望 skuId——购物车 transformCartItem 已透传 product.defaultSkuId
      //（CartItemView.skuId），直接用，不再逐项 getProduct 查详情（原 N 次额外请求）。
      // defaultSkuId 缺失（旧缓存/mock 无 skuId 数据）时兜底查一次详情。
      const itemsWithSku = await Promise.all(
        selectedItems.map(async (i) => {
          const skuId =
            i.product.defaultSkuId ?? (await productApi.getProduct(i.product.id))?.defaultSkuId;
          // P3-6（批3 复核）：与 cartApi 同款 businessError 口径——缺 SKU 是确定性失败，
          // 未来走离线队列时守卫按 err.name==='BusinessError' 拦截不入队，普通 Error 会被入队
          if (!skuId) throw businessError(`NO_SKU: ${i.product.id}`);
          return { skuId, quantity: i.quantity };
        }),
      );
      const paymentMethod = selectedMethod.toUpperCase();
      const order = await createOrder.mutateAsync({
        items: itemsWithSku,
        payload: {
          addressId: defaultAddress.id,
          paymentMethod,
          // 订单备注（20261129）：空串不传——后端落 null，详情页 null 不渲染
          ...(remark.trim() ? { remark: remark.trim().slice(0, 200) } : {}),
          // 替换品批1（D9/D13）：策略随单提交；SPECIFY 带白名单，其他策略不带（后端禁传）
          ...(replacementPolicy === 'SPECIFY'
            ? { replacementPolicy: 'SPECIFY' as const, allowedReplacementSkuIds: allowedSkuIds }
            : replacementPolicy === 'NONE'
              ? { replacementPolicy: 'NONE' as const }
              : {}),
        },
        totalPrice: finalTotal,
      });
      // Why: 开发环境自动确认订单（COD -> admin 确认；预付 -> 模拟支付+确认），
      // 让骑手端能看到配送任务。prod 走真实流程。
      if (__DEV__) {
        try {
          const { paymentApi } = await import('@/services/payment');
          await paymentApi.devAutoConfirm(order.id, paymentMethod);
        } catch (e) {
          // 确认失败不阻塞下单流程，订单仍已创建
          console.warn(
            '[checkout] devAutoConfirm failed:',
            e instanceof Error ? e.message : String(e),
          );
        }
      }
      // Why: 清掉本次下单的选中项，防回购物车重复下单（订单已成功，清购物车失败不误报下单失败）。
      // useClearCart 自带乐观更新（缓存瞬间清空）+ onSettled invalidate 校准。
      try {
        await clearCart.mutateAsync();
      } catch (e) {
        console.warn('[checkout] clearCart failed:', e instanceof Error ? e.message : String(e));
      }
      // Why: 下单成功清除本次会话的手选地址，避免污染下次结算（P16 决策 6）
      useAddressSelectionStore.getState().clear();
      // Why: 客户画像批3 B6 —— 下单成功记地址使用频次（下次结算预填最高频地址）
      recordOrderAddress(defaultAddress.id);
      toast.success(t('checkout.orderPlaced', { defaultValue: 'Order placed' }));
      // Why: P28 D2 - replace 传 orderId/orderNo/status，result 页据 status 渲染 S1-S5 状态机。
      //     replace 不入栈，避免返回键回到 checkout 重复下单
      router.replace({
        pathname: '/order/result',
        params: { orderId: order.id, orderNo: order.orderNo, status: order.status },
      });
    } catch (error: unknown) {
      // Why: 提取后端错误码，用 i18n 翻译
      const err = error as {
        response?: { data?: { error?: { code?: string; message?: string } } };
        message?: string;
      };
      const code = err?.response?.data?.error?.code;
      const fallback = err?.response?.data?.error?.message ?? err?.message;
      const translated = code ? t(`errors.${code}`, { defaultValue: fallback }) : fallback;
      toast.error(translated ?? t('checkout.orderFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaWrapper edges={['top', 'bottom']} style={{ backgroundColor: colors.background }}>
      <StatusBarConfig />
      <PrimaryHeader
        title={t('checkout.title')}
        showBack
        onBackPress={handleBack}
        rightActions={
          <Pressable
            onPress={() => router.push('/service')}
            hitSlop={8}
            style={styles.headerBtn}
            accessibilityRole="button"
            accessibilityLabel={t('checkout.customerService')}
          >
            <Icon symbol="support_agent" size={24} color={colors['on-primary']} />
          </Pressable>
        }
      />
      <View style={styles.contentWrap}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[styles.scroll, { paddingBottom: bottomBarH + spacing.md }]}
        >
          {/* DELIVERY ADDRESS 卡 */}
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors['surface-container-lowest'],
                borderColor: colors['outline-variant'],
              },
            ]}
          >
            <View style={styles.cardHeader}>
              <Text style={[styles.sectionTitle, { color: colors['on-surface-variant'] }]}>
                {t('checkout.section.deliveryAddress')}
              </Text>
              {defaultAddress && (
                <Pressable
                  onPress={() =>
                    router.push({ pathname: '/address/list', params: { from: 'checkout' } })
                  }
                  hitSlop={8}
                  style={({ pressed }) => [
                    styles.changeBtn,
                    { borderColor: colors['outline-variant'] },
                    pressed && { opacity: 0.7 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={t('checkout.address.changeA11y')}
                >
                  <Icon symbol="edit" size={16} color={colors.primary} />
                </Pressable>
              )}
            </View>
            <Pressable
              testID="checkout-address"
              onPress={() =>
                router.push({ pathname: '/address/list', params: { from: 'checkout' } })
              }
              style={({ pressed }) => [pressed && { opacity: 0.7 }]}
              accessibilityRole="button"
              accessibilityLabel={
                defaultAddress
                  ? `${defaultAddress.name}，${defaultAddress.district}${defaultAddress.detail}`
                  : t('checkout.selectAddress')
              }
            >
              {defaultAddress ? (
                <View style={styles.addressBody}>
                  <Icon symbol="location_on" size={20} color={colors.primary} />
                  <View style={styles.addressText}>
                    <Text style={[styles.addrName, { color: colors['on-surface'] }]}>
                      {defaultAddress.name}
                    </Text>
                    <Text style={[styles.addrDetail, { color: colors['on-surface-variant'] }]}>
                      {defaultAddress.province}
                      {defaultAddress.city}
                      {defaultAddress.district}
                      {defaultAddress.detail}
                    </Text>
                    {/* Why: 客户画像批3 B6 —— 频次预填来源提示（isDefault 命中不显示，手选会话内无提示需求）：
                        仅当该地址非 isDefault 且为本地频次最高时显示，解释「为什么预填了这个地址」 */}
                    {!defaultAddress.isDefault && smartPrefilled && (
                      <Text
                        style={[styles.smartHint, { color: colors['on-surface-variant'] }]}
                        testID="checkout-smart-address-hint"
                      >
                        <Icon symbol="history" size={12} color={colors['on-surface-variant']} />{' '}
                        {t('home.smartDefaultAddress')}
                      </Text>
                    )}
                  </View>
                </View>
              ) : (
                // U3 无地址态：图标 + 文字 + 箭头，引导点击
                <View style={styles.noAddressRow}>
                  <Icon symbol="add_location_alt" size={20} color={colors['on-surface-variant']} />
                  <Text style={[styles.noAddress, { color: colors['on-surface-variant'] }]}>
                    {t('checkout.selectAddress')}
                  </Text>
                  <Icon symbol="chevron_right" size={20} color={colors['on-surface-variant']} />
                </View>
              )}
            </Pressable>
            {/* B9 配送时效 ETA：real 模式 preview 返回的预估送达时间（mock 不展示） */}
            {etaText && !acceptingReservation && (
              <View style={styles.etaRow} testID="checkout-eta">
                <Icon symbol="schedule" size={14} color={colors.semantic.positive} />
                <Text style={[styles.etaText, { color: colors.semantic.positive }]}>
                  {t('checkout.estimatedDelivery', { time: etaText })}
                </Text>
              </View>
            )}
            {/* 预约单标注（保证金批A T5-c / 批D D2）：匹配仓打烊 → "接受预约 · {nextOpenAt} 可配送"。
                打烊时段 ETA 无意义，与 etaText 互斥展示；nextOpenAt 异常为 null 时退泛化文案（P3-2） */}
            {acceptingReservation && (
              <View style={styles.etaRow} testID="reservation-badge">
                <Icon symbol="update" size={14} color={colors.semantic.warning} />
                <Text style={[styles.etaText, { color: colors.semantic.warning }]}>
                  {nextOpenAtText
                    ? t('checkout.acceptingReservation', { time: nextOpenAtText })
                    : t('checkout.acceptingReservationGeneric')}
                </Text>
              </View>
            )}
          </View>

          {/* 业务增强批1 5.5：页内快速新增地址入口（不离开下单链路，Modal 内完成保存+自动选中；
              只动地址区块，replacement 三选一区块不改动） */}
          <Pressable
            testID="checkout-add-address-entry"
            onPress={() => setAddressModalVisible(true)}
            hitSlop={8}
            style={({ pressed }) => [styles.addAddressEntry, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel={t('checkout.address.addNewA11y')}
          >
            <Icon symbol="add" size={16} color={colors.primary} />
            <Text style={[styles.addAddressText, { color: colors.primary }]}>
              {t('checkout.address.addNew')}
            </Text>
          </Pressable>

          {/* U6 支付 + 摘要紧凑分组（gap md），地址卡独立留 lg 间距 */}
          <View style={styles.detailGroup}>
            {/* PAYMENT METHOD 区 */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors['on-surface-variant'] }]}>
                {t('checkout.section.paymentMethod')}
              </Text>
              <View style={styles.paymentList}>
                {availableMethods.map((m) => {
                  const selected = m.id === selectedMethod;
                  return (
                    <Pressable
                      key={m.id}
                      testID={`payment-${m.id}`}
                      onPress={() => {
                        userSelectedRef.current = true; // 手选哨兵：之后偏好/列表变化不再覆盖
                        setSelectedMethod(m.id);
                      }}
                      style={({ pressed }) => [
                        styles.paymentCard,
                        {
                          backgroundColor: colors['surface-container-lowest'],
                          borderColor: selected ? colors.primary : colors['outline-variant'],
                          borderWidth: selected ? 2 : 1,
                        },
                        pressed && { opacity: 0.85 },
                      ]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      accessibilityLabel={localize(m.name)}
                    >
                      <View style={styles.paymentLeft}>
                        <View
                          style={[
                            styles.paymentIconBox,
                            {
                              backgroundColor: selected
                                ? colors.primary + '14' // 原因：选中态 8% primary tint（'14'=0x14≈8% alpha），dark 自适应
                                : colors['surface-container'],
                            },
                          ]}
                        >
                          <Icon
                            symbol={m.icon}
                            size={20}
                            color={selected ? colors.primary : colors.secondary}
                          />
                        </View>
                        <View style={styles.paymentText}>
                          <Text style={[styles.paymentName, { color: colors['on-surface'] }]}>
                            {localize(m.name)}
                          </Text>
                          {m.subtitle && (
                            <Text
                              style={[
                                styles.paymentSubtitle,
                                { color: colors['on-surface-variant'] },
                              ]}
                            >
                              {localize(m.subtitle)}
                            </Text>
                          )}
                        </View>
                      </View>
                      <Icon
                        symbol={selected ? 'radio_button_checked' : 'radio_button_unchecked'}
                        size={20}
                        color={selected ? colors.primary : colors.outline}
                      />
                    </Pressable>
                  );
                })}
                {/* 批B 占位渠道"即将上线"区：可见不可选（点击提示暂未开通），与后端 R2 下单拒绝同口径 */}
                {comingSoonMethods.length > 0 && (
                  <View
                    testID="coming-soon-block"
                    style={[styles.comingSoonBlock, { borderTopColor: colors['outline-variant'] }]}
                  >
                    <Text style={[styles.comingSoonTitle, { color: colors.outline }]}>
                      {t('payment.methods.comingSoonTitle')}
                    </Text>
                    {comingSoonMethods.map((m) => (
                      <Pressable
                        key={m.id}
                        testID={`payment-${m.id}`}
                        onPress={() => toast.info(t('payment.methods.comingSoonHint'))}
                        accessibilityRole="button"
                        // C-P3-1（批4）：占位渠道卡 a11y 语义补「即将上线」状态（原仅渠道名）
                        accessibilityLabel={`${localize(m.name)} — ${t('payment.methods.comingSoonHint')}`}
                        style={({ pressed }) => [
                          styles.paymentCard,
                          styles.comingSoonCard,
                          { backgroundColor: colors['surface-container-lowest'] },
                          pressed && { opacity: 0.85 },
                        ]}
                      >
                        <View style={styles.paymentLeft}>
                          <View
                            style={[
                              styles.paymentIconBox,
                              { backgroundColor: colors['surface-container'] },
                            ]}
                          >
                            <Icon symbol={m.icon} size={20} color={colors.outline} />
                          </View>
                          <View style={styles.paymentText}>
                            <Text
                              style={[styles.paymentName, { color: colors['on-surface-variant'] }]}
                            >
                              {localize(m.name)}
                            </Text>
                            {m.subtitle && (
                              <Text
                                style={[
                                  styles.paymentSubtitle,
                                  { color: colors['on-surface-variant'] },
                                ]}
                              >
                                {localize(m.subtitle)}
                              </Text>
                            )}
                          </View>
                        </View>
                        <Icon symbol="hourglass_top" size={18} color={colors.outline} />
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            </View>

            {/* 替换品批1（2026-10-29 D9/D13）：缺货替换策略选择卡 */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors['on-surface-variant'] }]}>
                {t('checkout.replacement.sectionTitle')}
              </Text>
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: colors['surface-container-lowest'],
                    borderColor: colors['outline-variant'],
                  },
                ]}
              >
                {(
                  [
                    {
                      key: 'ALLOW',
                      labelKey: 'checkout.replacement.allow',
                      descKey: 'checkout.replacement.allowDesc',
                    },
                    {
                      key: 'SPECIFY',
                      labelKey: 'checkout.replacement.specify',
                      descKey: 'checkout.replacement.specifyDesc',
                    },
                    {
                      key: 'NONE',
                      labelKey: 'checkout.replacement.none',
                      descKey: 'checkout.replacement.noneDesc',
                    },
                  ] as const
                ).map((opt) => {
                  const selected = replacementPolicy === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      testID={`replacement-policy-${opt.key}`}
                      onPress={() => {
                        setReplacementPolicy(opt.key);
                      }}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      style={styles.replacementOptionRow}
                    >
                      <Icon
                        symbol={selected ? 'radio_button_checked' : 'radio_button_unchecked'}
                        size={20}
                        color={selected ? colors.primary : colors.outline}
                      />
                      <View style={styles.replacementOptionText}>
                        <Text style={[styles.paymentName, { color: colors['on-surface'] }]}>
                          {t(opt.labelKey)}
                        </Text>
                        <Text
                          style={[styles.paymentSubtitle, { color: colors['on-surface-variant'] }]}
                        >
                          {t(opt.descKey)}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
                {replacementPolicy === 'SPECIFY' && (
                  <View
                    style={[styles.specPickerBox, { borderTopColor: colors['outline-variant'] }]}
                  >
                    <Text style={[styles.paymentSubtitle, { color: colors['on-surface-variant'] }]}>
                      {t('checkout.replacement.pickHint', { count: allowedSkuIds.length })}
                    </Text>
                    {selectedItems.map((item) => {
                      const picked =
                        item.product.defaultSkuId != null &&
                        allowedSkuIds.includes(item.product.defaultSkuId);
                      return (
                        <Pressable
                          key={item.id}
                          testID={`spec-pick-${item.id}`}
                          onPress={() => toggleSpecPick(item.product.defaultSkuId)}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: picked }}
                          style={styles.replacementOptionRow}
                        >
                          <Icon
                            symbol={picked ? 'check_box' : 'check_box_outline_blank'}
                            size={20}
                            color={picked ? colors.primary : colors.outline}
                          />
                          <Text
                            style={[styles.paymentName, { color: colors['on-surface'] }]}
                            numberOfLines={1}
                          >
                            {localize(item.product.name)}
                          </Text>
                        </Pressable>
                      );
                    })}
                    {specifyInvalid && (
                      <Text style={[styles.stockWarn, { color: colors.semantic.warning }]}>
                        {t('checkout.replacement.specifyEmpty')}
                      </Text>
                    )}
                  </View>
                )}
              </View>
            </View>

            {/* 订单备注（20261129 补全链路：HTML 原型无此设计，新增朴素输入框，后端截断 200 字） */}
            <View style={styles.section}>
              <View style={styles.cardHeader}>
                <Text style={[styles.sectionTitle, { color: colors['on-surface-variant'] }]}>
                  {t('checkout.remark.label')}
                </Text>
                <Text style={[styles.paymentSubtitle, { color: colors['on-surface-variant'] }]}>
                  {t('checkout.remark.optional')}
                </Text>
              </View>
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: colors['surface-container-lowest'],
                    borderColor: colors['outline-variant'],
                  },
                ]}
              >
                <TextInput
                  testID="checkout-remark-input"
                  value={remark}
                  onChangeText={setRemark}
                  placeholder={t('checkout.remark.placeholder')}
                  placeholderTextColor={colors.outline}
                  multiline
                  maxLength={200}
                  accessibilityLabel={t('checkout.remark.label')}
                  style={[styles.remarkInput, { color: colors['on-surface'] }]}
                />
              </View>
            </View>

            {/* ORDER SUMMARY 区 */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors['on-surface-variant'] }]}>
                {t('checkout.section.orderSummary')}
              </Text>
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: colors['surface-container-lowest'],
                    borderColor: colors['outline-variant'],
                  },
                ]}
              >
                <View style={styles.summaryBody}>
                  {selectedItems.length === 0 ? (
                    <Text style={[styles.emptyText, { color: colors['on-surface-variant'] }]}>
                      {t('checkout.noItems')}
                    </Text>
                  ) : (
                    selectedItems.map((item) => (
                      <View key={item.id} style={styles.summaryItemRow}>
                        {/* U2 加 40×40 缩略图 */}
                        <SafeImage
                          source={{ uri: item.product.image }}
                          style={styles.summaryThumb}
                          variant="thumb"
                          lazy
                          recyclingKey={item.id}
                        />
                        <View style={styles.summaryItemInfo}>
                          <Text
                            style={[styles.summaryItemName, { color: colors['on-surface'] }]}
                            numberOfLines={1}
                          >
                            {localize(item.product.name)}
                          </Text>
                          <Text
                            style={[styles.summaryItemQty, { color: colors['on-surface-variant'] }]}
                          >
                            × {item.quantity}
                          </Text>
                          {/* B1 库存提示：库存 ≤ 购买量时警告「仅剩 X 件」（避免下单后才报 STOCK_EXCEEDED） */}
                          {item.product.stock != null &&
                            item.product.stock > 0 &&
                            item.product.stock <= item.quantity && (
                              <Text style={[styles.stockWarn, { color: colors.semantic.warning }]}>
                                {t('checkout.stockLow', { stock: item.product.stock })}
                              </Text>
                            )}
                        </View>
                        <Text style={[styles.summaryValueBold, { color: colors['on-surface'] }]}>
                          {formatPrice(item.product.price * item.quantity)}
                        </Text>
                      </View>
                    ))
                  )}
                  {/* U4 方案 F：SUMMARY 居中 + 两侧虚线（替 TaisDivider） */}
                  <View style={styles.summaryDivider}>
                    <View
                      style={[styles.dashedLine, { borderBottomColor: colors['outline-variant'] }]}
                    />
                    <Text style={[styles.summaryDividerLabel, { color: colors.outline }]}>
                      {t('checkout.section.summaryDivider')}
                    </Text>
                    <View
                      style={[styles.dashedLine, { borderBottomColor: colors['outline-variant'] }]}
                    />
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={[styles.summaryLabel, { color: colors['on-surface-variant'] }]}>
                      {t('checkout.summary.subtotal')}
                    </Text>
                    <Text style={[styles.summaryValue, { color: colors['on-surface-variant'] }]}>
                      {formatPrice(subtotal)}
                    </Text>
                  </View>
                  {/* Why: mock 纯展示 demo 折扣；real 模式整行可点 → 打开选券 Modal（preview 传 couponCode 聚合 discount） */}
                  {isMockMode ? (
                    <View style={styles.summaryRow}>
                      <Text style={[styles.discountLabel, { color: colors.semantic.positive }]}>
                        {t('checkout.summary.discount')}
                      </Text>
                      <Text style={[styles.discountLabel, { color: colors.semantic.positive }]}>
                        -{formatPrice(discount)}
                      </Text>
                    </View>
                  ) : (
                    <Pressable
                      onPress={() => setShowCouponModal(true)}
                      style={styles.summaryRow}
                      accessibilityRole="button"
                      accessibilityLabel={
                        selectedCouponCode
                          ? t('checkout.coupon.change')
                          : t('checkout.coupon.select')
                      }
                    >
                      <View style={styles.couponEntryLeft}>
                        <Icon
                          symbol="confirmation_number"
                          size={16}
                          color={colors.semantic.positive}
                        />
                        <Text
                          style={[styles.discountLabel, { color: colors.semantic.positive }]}
                          numberOfLines={1}
                        >
                          {selectedCouponCode ?? t('checkout.coupon.select')}
                        </Text>
                      </View>
                      <View style={styles.couponEntryRight}>
                        {discount > 0 && (
                          <Text style={[styles.discountLabel, { color: colors.semantic.positive }]}>
                            -{formatPrice(discount)}
                          </Text>
                        )}
                        <Icon
                          symbol="chevron_right"
                          size={16}
                          color={colors['on-surface-variant']}
                        />
                      </View>
                    </Pressable>
                  )}
                  <View style={styles.summaryRow}>
                    <Text style={[styles.summaryLabel, { color: colors['on-surface-variant'] }]}>
                      {t('checkout.summary.deliveryFee')}
                    </Text>
                    <Text style={[styles.summaryValue, { color: colors['on-surface-variant'] }]}>
                      {formatPrice(deliveryFee)}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          </View>
        </ScrollView>
        {/* U5 submitting overlay：覆盖内容区，不挡底部栏（底部栏在 overlay 之后渲染，置顶可见） */}
        {submitting && (
          <View style={[styles.submitOverlay, { backgroundColor: colors.scrim }]}>
            <View
              style={[
                styles.submitOverlayCard,
                { backgroundColor: colors['surface-container-lowest'] },
              ]}
            >
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={[styles.submitOverlayText, { color: colors['on-surface-variant'] }]}>
                {t('checkout.placingOrder')}
              </Text>
            </View>
          </View>
        )}
      </View>

      {/* 底部 bar：Secure Checkout + Final Total + 分隔线 + CONFIRM & PAY */}
      <View
        style={[
          styles.bottomBar,
          {
            backgroundColor: colors['surface-container-lowest'],
            borderColor: colors['outline-variant'],
            // P1-22：safe area 下缘实算（原固定高度覆盖不到手势条机型）
            paddingBottom: spacing.sm + insets.bottom,
          },
          shadowPresets.md,
        ]}
        onLayout={(e) => {
          // P1-22：实测底栏总高（含 inset 下缘）注入 scroll 底部留白（+md 间距）
          const h = Math.ceil(e.nativeEvent.layout.height);
          setBottomBarH((prev) => (prev === h ? prev : h));
        }}
      >
        <View style={styles.priceInfo}>
          <View style={styles.secureRow}>
            <Icon symbol="verified" size={14} color={colors.semantic.positive} />
            <Text style={[styles.secureText, { color: colors.semantic.positive }]}>
              {t('checkout.secure')}
            </Text>
          </View>
          <View style={styles.finalRow}>
            <Text style={[styles.finalLabel, { color: colors['on-surface-variant'] }]}>
              {t('checkout.summary.finalTotal')}
            </Text>
            <Text style={[styles.finalAmount, { color: colors.primary }]}>
              {formatPrice(finalTotal)}
            </Text>
          </View>
        </View>
        <View style={[styles.divider, { backgroundColor: colors['outline-variant'] }]} />
        <Pressable
          testID="checkout-submit"
          onPress={submit}
          disabled={
            selectedItems.length === 0 ||
            isOffline ||
            submitting ||
            createOrder.isPending ||
            !selectedMethod
          }
          style={({ pressed }) => [
            styles.payBtn,
            { backgroundColor: colors.primary },
            pressed && { transform: [{ scale: 0.97 }] },
            (selectedItems.length === 0 || isOffline || !selectedMethod) && { opacity: 0.5 },
          ]}
          accessibilityRole="button"
          // Why: P3-1 插值串自带 $（confirmAndPay: "...${{amount}}"），只统一数字格式
          //      （千分位与 formatPrice 同口径），不再叠加符号——currency 传空串去 $。
          accessibilityLabel={t('checkout.confirmAndPay', { amount: formatPrice(finalTotal, '') })}
        >
          <Text style={[styles.payBtnText, { color: colors['on-primary'] }]}>
            {t('checkout.confirmAndPay', { amount: formatPrice(finalTotal, '') })}
          </Text>
        </Pressable>
      </View>
      {/* ⚠️ 无 HTML 原型：选券 Modal 视觉参照 模块化处理HTML/优惠券卡片模块-优化原型.html compact-ticket */}
      <CouponPicker
        visible={showCouponModal}
        onClose={() => setShowCouponModal(false)}
        coupons={coupons ?? []}
        orderAmount={subtotal}
        selectedCode={selectedCouponCode}
        onSelect={setSelectedCouponCode}
      />
      {/* 业务增强批1 5.5：快速新增地址 Modal（保存→写列表→自动选中→留在 checkout） */}
      <CheckoutAddressModal
        visible={addressModalVisible}
        onClose={() => setAddressModalVisible(false)}
      />
    </SafeAreaWrapper>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.md, gap: spacing.lg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  headerBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  // U5 内容区包裹层（承载 submitting overlay 绝对定位）
  contentWrap: { flex: 1, position: 'relative' },
  submitOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    // P2-32：scrim 走 token（原 rgba(0,0,0,0.4) 字面量；bg 渲染期注入 colors.scrim）
  },
  submitOverlayCard: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    borderRadius: borderRadius.xl,
    alignItems: 'center',
    gap: spacing.sm,
    ...shadowPresets.md,
  },
  submitOverlayText: {
    ...typography['body-md'],
    fontWeight: '600',
  },

  // Card 通用
  card: {
    borderRadius: borderRadius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    ...typography['label-caps'],
    fontSize: 15, // U7 11→13→15 提升可读性 + 用户要求 Delivery address 字体大一点（3 section 共用统一）
    fontWeight: '700', // P1-19：800→700（字体仅加载 R/SB/B 三档，800 失真）；label-caps 默认即 700
  },
  section: { gap: spacing.sm },
  // U6 地址卡与支付+摘要分组：detailGroup 内部紧凑
  detailGroup: { gap: spacing.md },

  // Address
  changeBtn: {
    // U7 改纯图标描边方按钮（32×32）
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.md,
    borderWidth: 1,
  },
  addressBody: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  addressText: { flex: 1, gap: 2 },
  addrName: { ...typography['body-sm'], fontWeight: '700' },
  smartHint: {
    marginTop: 2,
    fontSize: 12,
  },
  addrDetail: { ...typography['body-sm'], fontSize: 12 },
  noAddressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  noAddress: { ...typography['body-md'], flex: 1 },
  // 5.5 快速新增地址文字链（地址卡底部，与「更换」图标按钮并列入口）
  addAddressEntry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: spacing.sm,
    alignSelf: 'flex-start',
  },
  addAddressText: {
    ...typography['body-sm'],
    fontWeight: '600',
  },

  // Payment
  paymentList: { gap: spacing.sm },
  paymentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderRadius: borderRadius.xl,
  },
  // 批B 占位渠道"即将上线"区：整块降透明度 + 虚线边界（区别于可选中卡片）
  comingSoonBlock: {
    gap: spacing.sm,
    marginTop: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: 1.5,
    borderStyle: 'dashed',
    // P2-33（主理人拍板 2026-10-26）：虚线随主题 outline-variant（原固定 rgba(0,0,0,0.12) dark ≈1.1:1 不可见；
    // 放弃原「light/dark 统一弱化」意图，dark 可见性优先；运行确认 #5 真机复核。bg 渲染期注入
  },
  comingSoonTitle: {
    ...typography['label-caps'],
    fontSize: 11,
    fontWeight: '700',
  },
  comingSoonCard: {
    borderWidth: 1,
    borderColor: 'transparent',
    opacity: 0.75,
  },
  paymentLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
  },
  paymentIconBox: {
    width: 40,
    height: 40,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentText: { gap: 2, flex: 1 },
  paymentName: { ...typography['body-sm'], fontWeight: '700' },
  paymentSubtitle: { ...typography['body-sm'], fontSize: 10 },

  // Order Summary
  summaryBody: { gap: spacing.sm },
  // 替换品批1：策略选择卡（radio 行 + SPECIFY 选品盒）
  replacementOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  replacementOptionText: { flex: 1 },
  // 订单备注输入框（20261129）：multiline 自高，无固定行数
  remarkInput: {
    ...typography['body-md'],
    minHeight: 72,
    textAlignVertical: 'top',
    padding: 0, // 卡片已给 padding，清 TextInput 默认内边距对齐
  },
  specPickerBox: {
    marginTop: spacing.xs,
    paddingTop: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    // 批1 D9：分隔线语义化 → outline-variant token（原 rgba(0,0,0,0.08) 直写；漂移：半透明→opaque token，调度已接受 20261128）——渲染期 :680 inline 注入
    gap: spacing.xs,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: { ...typography['body-sm'], flexShrink: 1 },
  summaryValue: { ...typography['body-sm'] },
  summaryValueBold: { ...typography['body-sm'], fontWeight: '700' },
  discountLabel: { ...typography['body-sm'] },
  // 选券入口（discount 行 real 模式）：左 icon+code，右 -金额+chevron
  couponEntryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flex: 1,
  },
  couponEntryRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  // B9 ETA 行（地址卡底部）：icon + 预估送达
  etaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
    paddingLeft: spacing.md,
  },
  etaText: { ...typography['label-caps'], fontSize: 11 },
  // B1 库存警告（商品行 quantity 下方，仅库存紧张时显示）
  stockWarn: { ...typography['label-caps'], fontSize: 10 },
  // U2 商品行：缩略图 + 名称/数量 + 价格
  summaryItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  summaryThumb: {
    width: 40,
    height: 40,
    borderRadius: borderRadius.md,
    backgroundColor: 'transparent',
  },
  summaryItemInfo: { flex: 1, gap: 2 },
  summaryItemName: { ...typography['body-sm'], fontWeight: '600', fontSize: 13 },
  summaryItemQty: { ...typography['body-sm'], fontSize: 11 },
  // U4 方案 F：SUMMARY 居中 + 两侧虚线
  summaryDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginVertical: spacing.xs,
  },
  dashedLine: {
    flex: 1,
    borderBottomWidth: 1.5,
    borderStyle: 'dashed',
  },
  summaryDividerLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  emptyText: { ...typography['body-md'], textAlign: 'center', padding: spacing.lg },

  // Bottom bar
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: layout['container-margin'],
    paddingVertical: spacing.sm,
    gap: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  priceInfo: { flex: 1, gap: 2 },
  secureRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  secureText: {
    ...typography['label-caps'],
    fontSize: 10,
  },
  finalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  finalLabel: { ...typography['body-sm'], fontSize: 12 },
  finalAmount: {
    ...typography['price-display'],
    fontSize: 20,
    fontWeight: '700',
  },
  divider: { width: 1, height: 40 },
  payBtn: {
    // P1-19：sm+2 魔法算式→md（16×2+文案 ≈47px，达 44px 触控线）
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    ...shadowPresets.md,
  },
  payBtnText: {
    // 批1 D2 注入：payBtn 底 :924 colors.primary token→字跟底走（渲染期 inline 注入）
    ...typography['label-caps'],
    fontWeight: '700',
  },
});
