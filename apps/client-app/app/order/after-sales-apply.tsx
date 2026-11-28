// HTML 原型：第三梯队HTML原型设计/P13-售后申请页-优化原型.html（2026-08-07 出）
// AfterSalesApplyPage - 售后申请页
// 结构：商品卡片 + 申请类型 + 退款原因 + 问题描述 + 凭证照片 + 底部提交栏
//
// TODO(长期):
// 1. 凭证照片上传接 OSS / 本地文件上传（B2 待后端）
// 注：决策 7 已删电话字段（联系方式独立卡片砍掉，不接 useUser —— 售后页放用户自己电话语义错）
// 注：POST /client/refunds 已就绪（reason 8 值 + items[] 部分退款），Commit 7 接 useCreateRefund
import { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeBack } from '@/hooks/useSafeBack';
import { useNetwork } from '@/hooks/useNetwork';
import { useTranslation } from 'react-i18next';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTheme, spacing, layout, typography, borderRadius, shadowPresets } from '@/theme';
import { SafeImage } from '@/components/ui/SafeImage/SafeImage';
import { SafeAreaWrapper } from '@/components/layout/SafeAreaWrapper';
import { PrimaryHeader } from '@/components/layout/PrimaryHeader';
import { StatusBarConfig } from '@/components/layout/StatusBar';
import { TaisPattern } from '@/components/cultural/TaisPattern';
import { Icon } from '@/components/ui/Icon';
import { PriceText } from '@/components/ui/PriceText';
import { PageSkeleton } from '@/components/feedback/PageSkeleton/PageSkeleton';
import { ErrorState } from '@/components/feedback/ErrorState';
import { toast } from '@/store/toastStore';
import { getApiErrorMessage } from '@/utils/error';
import { useOrder } from '@/services/queries/useOrders';
import { useCreateRefund } from '@/services/queries/useRefunds';
import { uploadsApi } from '@/services/uploads';
import { REASON_KEY_TO_ENUM } from '@/services/refunds';
import { PhotoUploadTile } from '@/components/ui/PhotoUploadTile';
import {
  createSlot,
  slotToUploading,
  slotToDone,
  slotToError,
  precheckImage,
  PrecheckError,
  type UploadSlot,
} from '@meimart/upload-core';
import { useLocalizer } from '@/i18n';
import { afterSalesApplySchema, type AfterSalesApplyValues } from '@/forms/schemas/service';

// 批1 D2：checkBox selected（底 :360 colors.primary token）/ submitBtn（底 :699 colors.primary token）
//   → 字色走 colors['on-primary']（原 ON_PRIMARY 固定白定义删除；submitText 静态段 :988 渲染期 inline 注入）

// 导出供测试同源自证对账（B 部分 批4：key ↔ enum 映射 + locales 对账）
export const REFUND_REASON_KEYS = [
  'afterSales.reasons.expired',
  'afterSales.reasons.damaged',
  'afterSales.reasons.wrongItem',
  'afterSales.reasons.shortage',
  'afterSales.reasons.quality',
];

const REFUND_TYPES = [
  {
    id: 'refund-only',
    labelKey: 'afterSales.types.refundOnly',
    descKey: 'afterSales.types.refundOnlyDesc',
    icon: 'payments',
  },
  {
    id: 'return-refund',
    labelKey: 'afterSales.types.returnRefund',
    descKey: 'afterSales.types.returnRefundDesc',
    icon: 'local_shipping',
  },
] as const;

// F5 多商品选择 state（每商品 selected + refundQty，order 加载后初始化全选全数量）
interface ItemState {
  orderItemId: string;
  refundQty: number;
  selected: boolean;
}

export default function AfterSalesApplyPage() {
  const handleBack = useSafeBack();
  const { t } = useTranslation();
  const { isOffline } = useNetwork();
  const { colors } = useTheme();
  const localize = useLocalizer();
  // Why: 短期入参 = orderId（由 order/[id].tsx 跳来时传入），长期改为 afterSalesId
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const { data: order, isLoading, isError, refetch } = useOrder(orderId);

  const { control, handleSubmit, setValue } = useForm<AfterSalesApplyValues>({
    resolver: zodResolver(afterSalesApplySchema),
    defaultValues: { type: 'refund-only', reason: '', description: '' },
    // F3：onBlur -> onChange（typeCard/reason 点击后即时校验反馈）
    mode: 'onChange',
  });
  const typeValue = useWatch({ control, name: 'type' }) as AfterSalesApplyValues['type'];
  const reasonValue = useWatch({ control, name: 'reason' }) as string;
  const createRefund = useCreateRefund();

  // F5 多商品：itemStates 管理每商品勾选 + 退款数量，order 加载后初始化全选全数量
  const [itemStates, setItemStates] = useState<ItemState[]>([]);
  // P13 B2 售后凭证照片：URL 数组（upload 端点返回），最多 3 张；uploading 控制按钮 disable + loading
  // 批B（U3/U4）：photos 改持 UploadSlot 状态机——内联拟真进度 + 失败保留本地预览可重试
  const [photos, setPhotos] = useState<string[]>([]);
  const [slots, setSlots] = useState<UploadSlot[]>([]);
  const [uploading, setUploading] = useState(false);
  useEffect(() => {
    if (!order) return;
    // 原因：order 是 react-query 缓存（引用稳定），加载完成时初始化 items 全选全数量；非 derived（用户可改勾选/数量）
    // Why 无 disable 指令：插件规则对「useEffect 内多语句 setState」不触发（改动2 自审实测，
    // 加指令反报 Unused eslint-disable）；规则升级若触发再按当时 lint 输出补
    setItemStates(
      order.items.map((it) => ({
        orderItemId: it.id,
        refundQty: it.quantity,
        selected: true,
      })),
    );
  }, [order]);
  const refundAmount = useMemo(
    () =>
      itemStates.reduce((sum, st) => {
        if (!st.selected) return sum;
        const it = order?.items.find((oi) => oi.id === st.orderItemId);
        return sum + (it ? it.product.price * st.refundQty : 0);
      }, 0),
    [itemStates, order],
  );
  const updateItemState = (idx: number, patch: Partial<ItemState>) =>
    setItemStates((prev) => prev.map((st, i) => (i === idx ? { ...st, ...patch } : st)));

  if (isLoading) {
    return (
      <SafeAreaWrapper
        edges={['top', 'bottom']}
        style={{ backgroundColor: colors.background, flex: 1 }}
      >
        <StatusBarConfig />
        <PrimaryHeader title={t('afterSales.applyTitle')} showBack onBackPress={handleBack} />
        {/* 批2 阶段2（D8 审计）：loading 遮罩换 PageSkeleton(detail)，只换组件不动结构 */}
        <PageSkeleton variant="detail" />
      </SafeAreaWrapper>
    );
  }

  if (isError || !order) {
    return (
      <SafeAreaWrapper
        edges={['top', 'bottom']}
        style={{ backgroundColor: colors.background, flex: 1 }}
      >
        <StatusBarConfig />
        <PrimaryHeader title={t('afterSales.applyTitle')} showBack onBackPress={handleBack} />
        <ErrorState
          message={t('errors.orderNotFound', { defaultValue: 'Order not found' })}
          onRetry={() => refetch()}
        />
      </SafeAreaWrapper>
    );
  }

  // P13 B2 选图 + 上传：expo-image-picker → 预校验（批B A4）→ uploadsApi.refundEvidence → push URL（最多 3 张）
  // 批B（U3/U4）：选图即建 slot（本地预览立即可见）→ uploading 拟真进度 → done/error；
  // 失败保留本地预览（slotToError），network 类给重试钮，business 类（校验拒绝）提示换一张
  const handleAddPhoto = async () => {
    if (photos.length >= 3) {
      toast.info(t('afterSales.photoLimitReached', { defaultValue: 'Up to 3 photos' }));
      return;
    }
    if (uploading) return; // 防重复点
    // Q3 弱网离线前置检测（规则12：凭证照片上传属关键操作，离线时阻止并明确提示，不静默失败）
    if (isOffline) {
      toast.error(t('common.youAreOffline'));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false, // 售后凭证不裁剪，保留原始任意比例（后端最小 100×100 无上限无 1:1）
      quality: 0.8,
      allowsMultipleSelection: false,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    // 批B A4 前端预校验：100×100 下界（generic 场景）与后端同码，拦得住的不消耗弱网往返
    try {
      precheckImage('generic', {
        mimeType: asset.mimeType,
        sizeBytes: asset.fileSize ?? null,
        width: asset.width ?? 0,
        height: asset.height ?? 0,
      });
    } catch (err) {
      if (err instanceof PrecheckError) {
        toast.error(t(`errors.${err.code}`, { defaultValue: err.message }));
        return;
      }
      throw err;
    }
    const slotId = `evidence-${Date.now()}`;
    const slot = createSlot(slotId, asset.uri);
    setSlots((prev) => [...prev, slot]);
    setUploading(true);
    try {
      // 第四轮批4 P3：删死语句 slotToUploading(slot)（纯函数返回新对象，弃值无副作用；
      // 真正的状态落盘是下一行 setSlots）
      setSlots((prev) => prev.map((s) => (s.id === slotId ? { ...slotToUploading(s) } : s)));
      const uploaded = await uploadsApi.refundEvidence(asset.uri, asset.mimeType ?? 'image/jpeg');
      setSlots((prev) => prev.map((s) => (s.id === slotId ? slotToDone(s, uploaded.url) : s)));
      setPhotos((prev) => [...prev, uploaded.url]);
    } catch (err) {
      // U4：失败保留本地预览；network 类重试由 slot 驱动，business 类提示换一张
      setSlots((prev) => prev.map((s) => (s.id === slotId ? slotToError(s, err) : s)));
      // 原因：后端 E-UPLOAD-001/002（magic bytes/尺寸/MinIO 故障）
      // getApiErrorMessage 提取后端 message（如「文件内容不是有效的图片」），非 axios 技术文案
      toast.error(getApiErrorMessage(err, t('afterSales.uploadFailed')));
    } finally {
      setUploading(false);
    }
  };

  // U4 手动重试：error 态 slot 重新走上传（slotToError 已保留 localUri）
  const handleRetrySlot = async (slotId: string) => {
    const target = slots.find((s) => s.id === slotId);
    if (!target?.localUri || uploading) return;
    setUploading(true);
    try {
      setSlots((prev) => prev.map((s) => (s.id === slotId ? slotToUploading(s) : s)));
      const uploaded = await uploadsApi.refundEvidence(
        target.localUri,
        target.localUri.endsWith('.png') ? 'image/png' : 'image/jpeg',
      );
      setSlots((prev) => prev.map((s) => (s.id === slotId ? slotToDone(s, uploaded.url) : s)));
      setPhotos((prev) => [...prev, uploaded.url]);
    } catch (err) {
      setSlots((prev) => prev.map((s) => (s.id === slotId ? slotToError(s, err) : s)));
      toast.error(getApiErrorMessage(err, t('afterSales.uploadFailed')));
    } finally {
      setUploading(false);
    }
  };

  // 批B 修复 P2-1：error 态 slot 的删除只移除 slot 本身（放弃这张失败上传），
  // 不动 photos（error slot 未入 photos，无对应下标可删）
  const removeErrorSlot = (slotId: string) => {
    setSlots((prev) => prev.filter((s) => s.id !== slotId));
  };

  const handleDeletePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
    // 同步移除对应 slot（photos 与 slots 按 push 顺序一一对应；error 态 slot 未入 photos，按下标对不齐时按剩余数裁剪）
    setSlots((prev) => {
      const doneSlots = prev.filter((s) => s.state === 'done');
      const removed = doneSlots[index];
      return prev.filter((s) => s.id !== removed?.id);
    });
  };

  // Commit 7+8：接真实 POST /client/refunds（Commit 7 整单 / Commit 8 部分退款 items[]）
  // reason i18n key -> enum 映射（service 层 REASON_KEY_TO_ENUM）；onSuccess 跳 detail 传 refund.id
  const submit = handleSubmit(async (values) => {
    const selected = itemStates.filter((st) => st.selected);
    if (selected.length === 0) {
      toast.error(
        t('afterSales.selectItemPrompt', { defaultValue: 'Please select at least one item' }),
      );
      return;
    }
    const reason = REASON_KEY_TO_ENUM[values.reason] ?? 'OTHER';
    // refundType: 用户选 refund-only/return-refund -> 后端 enum REFUND_ONLY/RETURN_REFUND（P14 I1/T3 读真实）
    const refundType = values.type === 'return-refund' ? 'RETURN_REFUND' : 'REFUND_ONLY';
    try {
      const refund = await createRefund.mutateAsync({
        orderId,
        reason,
        reasonDetail: values.description,
        // F5 部分退款：items[] 用 orderItemId（OrderItem.id 非 skuId，transformOrderItem 已映射 raw.id）
        items: selected.map(({ orderItemId, refundQty }) => ({ orderItemId, refundQty })),
        // P13 B2 凭证照片 URL 数组（空时不传，向后兼容；后端 isOwnUrl 校验 + max 9）
        photos: photos.length > 0 ? photos : undefined,
        refundType,
      });
      toast.success(t('afterSales.submittedDesc'));
      router.replace({
        pathname: '/order/after-sales-detail',
        params: { id: refund.id },
      });
    } catch (err) {
      // 后端 E-REFUND-001（订单状态不允许）/ E-REFUND-002（重复退款，最常见 409）等
      // getApiErrorMessage 提取后端 message（如「Refund already in progress (status: PENDING)」），
      // 非 axios 默认「Request failed with status 409」技术文案
      toast.error(getApiErrorMessage(err, t('errors.generic')));
    }
  });

  return (
    <SafeAreaWrapper
      edges={['top', 'bottom']}
      style={{ backgroundColor: colors.background, flex: 1 }}
    >
      <StatusBarConfig />
      <PrimaryHeader title={t('afterSales.applyTitle')} showBack onBackPress={handleBack} />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          {/* 商品卡片 - F5 多商品选择（保留纹样主卡） */}
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors['surface-container-lowest'],
                borderColor: colors['outline-variant'],
              },
            ]}
          >
            <View style={styles.cardPattern} pointerEvents="none">
              <TaisPattern width={400} height={60} opacity={0.15} />
            </View>
            <View style={styles.cardHeader}>
              <Icon symbol="shopping_cart" size={16} color={colors.primary} />
              <Text style={[styles.cardHeaderText, { color: colors.primary }]}>
                {t('afterSales.productLabel', { defaultValue: 'Product' })}
              </Text>
            </View>
            {order.items.map((it, idx) => {
              const state = itemStates[idx];
              const selected = state?.selected ?? true;
              const refundQty = state?.refundQty ?? it.quantity;
              return (
                <View
                  key={it.id}
                  style={[
                    styles.itemRow,
                    idx > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: colors['outline-variant'],
                    },
                  ]}
                >
                  <Pressable
                    onPress={() => updateItemState(idx, { selected: !selected })}
                    style={[
                      styles.checkBox,
                      {
                        backgroundColor: selected ? colors.primary : 'transparent',
                        borderColor: selected ? colors.primary : colors.outline,
                      },
                    ]}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={t('afterSales.a11y.productItem', {
                      label: t('afterSales.productLabel', { defaultValue: 'Product' }),
                      name: localize(it.product.name),
                    })}
                    testID={`item-check-${it.id}`}
                  >
                    {selected ? (
                      <Icon symbol="check" size={15} color={colors['on-primary']} />
                    ) : null}
                  </Pressable>
                  <View
                    style={[
                      styles.itemThumb,
                      { backgroundColor: colors['surface-container-lowest'] },
                    ]}
                  >
                    {it.product.image ? (
                      <SafeImage
                        source={{ uri: it.product.image }}
                        style={styles.productImg}
                        resizeMode="cover"
                        variant="thumb"
                        lazy
                        recyclingKey={it.id}
                      />
                    ) : null}
                  </View>
                  <View style={styles.itemText}>
                    <Text
                      style={[styles.itemName, { color: colors['on-surface'] }]}
                      numberOfLines={2}
                    >
                      {localize(it.product.name)}
                    </Text>
                    <PriceText value={it.product.price} size="sm" />
                  </View>
                  <View style={[styles.qtyStepper, { borderColor: colors['outline-variant'] }]}>
                    <Pressable
                      onPress={() =>
                        updateItemState(idx, { refundQty: Math.max(1, refundQty - 1) })
                      }
                      style={styles.qtyBtn}
                      accessibilityRole="button"
                      accessibilityLabel={t('afterSales.decreaseQty', {
                        defaultValue: 'Decrease quantity',
                      })}
                    >
                      <Text style={[styles.qtyBtnText, { color: colors['on-surface-variant'] }]}>
                        −
                      </Text>
                    </Pressable>
                    <Text style={[styles.qtyVal, { color: colors['on-surface'] }]}>
                      {refundQty}
                    </Text>
                    <Pressable
                      onPress={() =>
                        updateItemState(idx, { refundQty: Math.min(it.quantity, refundQty + 1) })
                      }
                      style={styles.qtyBtn}
                      accessibilityRole="button"
                      accessibilityLabel={t('afterSales.increaseQty', {
                        defaultValue: 'Increase quantity',
                      })}
                    >
                      <Text style={[styles.qtyBtnText, { color: colors['on-surface-variant'] }]}>
                        +
                      </Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>

          {/* 申请类型卡片 */}
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors['surface-container-lowest'],
                borderColor: colors['outline-variant'],
              },
            ]}
          >
            <Text style={[styles.label, { color: colors['on-surface'] }]}>
              {t('afterSales.typeLabel')}
            </Text>
            <View style={styles.typesRow}>
              {REFUND_TYPES.map((rt) => {
                const active = typeValue === rt.id;
                return (
                  <Pressable
                    key={rt.id}
                    onPress={() => setValue('type', rt.id)}
                    style={[
                      styles.typeCard,
                      {
                        backgroundColor: active
                          ? colors['surface-container-high']
                          : colors['surface-container-low'],
                        borderColor: active ? colors.primary : colors['outline-variant'],
                        borderWidth: active ? 2 : StyleSheet.hairlineWidth,
                      },
                    ]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={t(rt.labelKey)}
                    testID={`type-${rt.id}`}
                  >
                    <View
                      style={[
                        styles.typeIconBox,
                        { backgroundColor: active ? colors.primary : colors['surface-container'] },
                      ]}
                    >
                      <Icon
                        symbol={rt.icon}
                        size={20}
                        color={active ? colors['on-primary'] : colors['on-surface-variant']}
                      />
                    </View>
                    <View style={styles.typeBody}>
                      <Text style={[styles.typeName, { color: colors['on-surface'] }]}>
                        {t(rt.labelKey)}
                      </Text>
                      <Text style={[styles.typeDesc, { color: colors['on-surface-variant'] }]}>
                        {t(rt.descKey)}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* 退款原因卡片（RC1：Chip 横排 → 纵向 radio 列表） */}
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors['surface-container-lowest'],
                borderColor: colors['outline-variant'],
              },
            ]}
          >
            <Text style={[styles.label, { color: colors['on-surface'] }]}>
              {t('afterSales.reasonLabel')}
            </Text>
            <View style={styles.reasonList}>
              {REFUND_REASON_KEYS.map((key, idx) => {
                const active = reasonValue === key;
                const isLast = idx === REFUND_REASON_KEYS.length - 1;
                return (
                  <Pressable
                    key={key}
                    onPress={() => setValue('reason', key)}
                    style={[
                      styles.reasonItem,
                      { borderBottomColor: colors['outline-variant'] },
                      isLast && { borderBottomWidth: 0 },
                    ]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={t(key)}
                    testID={`reason-${key}`}
                  >
                    <View
                      style={[
                        styles.radio,
                        { borderColor: active ? colors.primary : colors.outline },
                      ]}
                    >
                      {active ? (
                        <View style={[styles.radioDot, { backgroundColor: colors.primary }]} />
                      ) : null}
                    </View>
                    <Text
                      style={[
                        styles.reasonText,
                        {
                          color: active ? colors.primary : colors['on-surface'],
                          fontWeight: active ? '600' : '400',
                        },
                      ]}
                    >
                      {t(key)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* 描述卡片 */}
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors['surface-container-lowest'],
                borderColor: colors['outline-variant'],
              },
            ]}
          >
            <Text style={[styles.label, { color: colors['on-surface'] }]}>
              {t('afterSales.descLabel')}
            </Text>
            <Controller
              control={control}
              name="description"
              render={({ field: { value, onChange }, fieldState: { error } }) => (
                <>
                  <TextInput
                    value={value}
                    onChangeText={onChange}
                    placeholder={t('afterSales.applyPlaceholder')}
                    placeholderTextColor={colors['on-surface-variant']}
                    multiline
                    numberOfLines={4}
                    style={[
                      styles.textarea,
                      {
                        color: colors['on-surface'],
                        backgroundColor: colors['surface-container-low'],
                        borderColor: error ? colors.error : colors['outline-variant'],
                      },
                    ]}
                    testID="aftersales-content"
                  />
                  <Text style={[styles.counter, { color: colors['on-surface-variant'] }]}>
                    {`${(value ?? '').length} / 500`}
                  </Text>
                  {error?.message && (
                    <Text
                      style={[styles.errorText, { color: colors.error }]}
                      accessibilityRole="alert"
                    >
                      {error.message}
                    </Text>
                  )}
                </>
              )}
            />
          </View>

          {/* V2 凭证照片卡片（从描述卡拆出，独立卡片） */}
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors['surface-container-lowest'],
                borderColor: colors['outline-variant'],
              },
            ]}
          >
            <Text style={[styles.label, { color: colors['on-surface'] }]}>
              {t('afterSales.evidenceLabel', { defaultValue: 'Upload evidence (optional)' })}
            </Text>
            <View style={styles.photosRow}>
              {/* 批B U3/U4：统一图片位组件——空位添加 + done 删除 + error 重试（保留本地预览） */}
              {slots.map((slot) => {
                const idx = photos.indexOf(slot.remoteUrl ?? '');
                return (
                  <PhotoUploadTile
                    key={slot.id}
                    state={slot.state === 'idle' ? 'uploading' : slot.state}
                    uri={slot.state === 'done' ? slot.remoteUrl : slot.localUri}
                    progress={slot.progress}
                    errorKind={slot.errorKind}
                    errorCode={slot.errorCode}
                    errorMessage={
                      slot.errorCode
                        ? t(`errors.${slot.errorCode}`, { defaultValue: slot.errorMessage })
                        : slot.errorMessage
                    }
                    retryLabel={t('common.retry', { defaultValue: 'Retry' })}
                    addA11yLabel={t('afterSales.addPhotoA11y', {
                      defaultValue: 'Add evidence photo',
                    })}
                    retryA11yLabel={t('common.retry', { defaultValue: 'Retry' })}
                    deleteA11yLabel={t('afterSales.deletePhotoA11y', {
                      defaultValue: 'Delete photo',
                    })}
                    onRetry={() => void handleRetrySlot(slot.id)}
                    // 批B 修复 P2-1：error slot 未入 photos（idx 恒 -1），走 handleDeletePhoto(0) 会误删
                    // photos[0]；error 删除 = 放弃这张，只移除 slot 本身。done slot 才走下标路径。
                    onDelete={() =>
                      slot.state === 'error'
                        ? removeErrorSlot(slot.id)
                        : handleDeletePhoto(idx >= 0 ? idx : 0)
                    }
                    testID={`aftersales-photo-${slot.id}`}
                  />
                );
              })}
              {photos.length + slots.filter((s) => s.state === 'error').length < 3 && (
                <PhotoUploadTile
                  addLabel={t('afterSales.addPhoto', { defaultValue: 'Add' })}
                  addA11yLabel={t('afterSales.addPhotoA11y', {
                    defaultValue: 'Add evidence photo',
                  })}
                  onAdd={() => void handleAddPhoto()}
                  disabled={uploading || photos.length >= 3}
                  testID="aftersales-add-photo"
                />
              )}
            </View>
            <Text style={[styles.photoHint, { color: colors['on-surface-variant'] }]}>
              {t('afterSales.evidenceLimit', { defaultValue: 'Up to 3 photos, JPG / PNG' })}
            </Text>
          </View>
        </ScrollView>

        {/* 底部提交按钮栏（R1 加退款说明行；D1 删联系卡） */}
        <View
          style={[
            styles.bottomBar,
            {
              backgroundColor: colors['surface-container-lowest'],
              borderTopColor: colors['outline-variant'],
            },
            shadowPresets.md,
          ]}
        >
          <View style={styles.bottomRow}>
            <View style={styles.refundAmountBox}>
              <Text style={[styles.refundLabel, { color: colors['on-surface-variant'] }]}>
                {t('afterSales.refundAmount', { defaultValue: 'Refund amount' })}
              </Text>
              <PriceText value={refundAmount} size="lg" />
            </View>
            <Pressable
              onPress={submit}
              disabled={createRefund.isPending}
              style={({ pressed }) => [
                styles.submitBtn,
                { backgroundColor: colors.primary },
                pressed && { transform: [{ scale: 0.98 }] },
                createRefund.isPending && { opacity: 0.6 },
              ]}
              accessibilityRole="button"
              accessibilityState={{ disabled: createRefund.isPending }}
              accessibilityLabel={t('afterSales.applySubmit')}
              testID="aftersales-submit"
            >
              <Text style={[styles.submitText, { color: colors['on-primary'] }]}>
                {t('afterSales.applySubmit')}
              </Text>
            </Pressable>
          </View>
          <View style={styles.refundNoteRow}>
            <Icon symbol="info" size={13} color={colors['on-surface-variant']} />
            <Text style={[styles.refundNoteText, { color: colors['on-surface-variant'] }]}>
              {t('afterSales.refundNote')}
            </Text>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaWrapper>
  );
}

const styles = StyleSheet.create({
  scroll: {
    padding: layout['container-margin'],
    // 删 paddingBottom: 140（KeyboardAvoidingView 改造：底部栏 normal flow 不遮挡 ScrollView 内容）
    gap: spacing.md,
  },
  card: {
    borderRadius: borderRadius.xl,
    padding: spacing.md,
    position: 'relative',
    overflow: 'hidden',
    // V1（去 shadow 改 border）：商品主卡保留 TaisPattern 纹样突出，其余卡 border 分区（对齐 HTML 优化栏 opt-card）
    borderWidth: StyleSheet.hairlineWidth,
  },
  cardPattern: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.sm,
    zIndex: 2,
  },
  cardHeaderText: {
    ...typography['label-caps'],
    fontWeight: '700',
    fontSize: 11,
  },
  // F5 多商品列表项（替换旧单商品 product 系列，productImg 保留复用）
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemThumb: {
    width: 48,
    height: 48,
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
  },
  productImg: {
    width: '100%',
    height: '100%',
  },
  itemText: {
    flex: 1,
    gap: 2,
  },
  itemName: {
    ...typography['body-sm'],
    fontWeight: '700',
  },
  qtyStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
  },
  qtyBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyBtnText: {
    fontSize: 16,
    fontWeight: '700',
  },
  qtyVal: {
    minWidth: 28,
    textAlign: 'center',
    ...typography['body-sm'],
    fontWeight: '600',
  },
  label: {
    ...typography['body-md'],
    fontWeight: '700',
    marginBottom: spacing.sm,
  },
  subLabel: {
    ...typography['label-caps'],
    fontSize: 11,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  typesRow: {
    // F1 横排改纵向（激活态视觉太重 + 无说明文案）
    flexDirection: 'column',
    gap: spacing.sm,
  },
  typeCard: {
    // F1 横排实底 → 纵向列表（icon 盒 + 标题 + 描述），激活态 primary 描边 + 浅底（对齐 HTML opt-type）
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  typeIconBox: {
    width: 36,
    height: 36,
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeBody: {
    flex: 1,
  },
  typeName: {
    ...typography['body-sm'],
    fontWeight: '700',
  },
  typeDesc: {
    ...typography['body-sm'],
    fontSize: 11,
    marginTop: 2,
    lineHeight: 16,
  },
  reasonList: {
    // RC1 Chip 横排 → 纵向 radio 列表（对齐 HTML opt-reason）
    flexDirection: 'column',
  },
  reasonItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  reasonText: {
    flex: 1,
    ...typography['body-md'],
  },
  textarea: {
    minHeight: 100,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    textAlignVertical: 'top',
    borderWidth: StyleSheet.hairlineWidth,
    ...typography['body-md'],
  },
  errorText: {
    ...typography['body-sm'],
    marginTop: spacing.xs,
  },
  photosRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  photoAddBtn: {
    width: 72,
    height: 72,
    borderRadius: borderRadius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  photoAddText: {
    ...typography['label-caps'],
    fontSize: 10,
  },
  // P13 B2 缩略图：72×72 圆角 + 删除按钮右上角悬浮
  photoThumb: {
    width: 72,
    height: 72,
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    position: 'relative',
  },
  photoThumbImg: {
    width: '100%',
    height: '100%',
  },
  photoDeleteBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoHint: {
    // F4 照片上传提示
    ...typography['body-sm'],
    fontSize: 11,
    marginTop: spacing.sm,
  },
  counter: {
    // F2 描述框字数统计
    ...typography['body-sm'],
    fontSize: 11,
    textAlign: 'right',
    marginTop: spacing.xs,
  },
  bottomBar: {
    // KeyboardAvoidingView 改造：去 position absolute，底部栏 normal flow（ScrollView 之后，KeyboardAvoidingView 内）
    flexDirection: 'column',
    padding: spacing.md,
    gap: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  refundAmountBox: {
    gap: 2,
  },
  refundNoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  refundNoteText: {
    ...typography['body-sm'],
    fontSize: 11,
    flex: 1,
  },
  refundLabel: {
    ...typography['label-caps'],
    fontSize: 10,
  },
  submitBtn: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: {
    // 批1 D2 注入：submitBtn 底 colors.primary token→字跟底走（渲染期 inline 注入）
    ...typography['label-caps'],
    fontWeight: '700',
    fontSize: 14,
  },
});
