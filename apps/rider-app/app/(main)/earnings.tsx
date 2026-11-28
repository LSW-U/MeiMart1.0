import { useRouter } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { EarningCard } from '../../src/components/business/EarningCard';
import { HistoryItem } from '../../src/components/business/HistoryItem';
import { QueryBoundary } from '../../src/components/feedback/QueryBoundary';
import { AppIcon, Button } from '../../src/components/ui';
import { useGoBack } from '../../src/hooks/useGoBack';
import { useTranslation, type TranslationKey } from '../../src/i18n/useTranslation';
import { colors } from '../../src/theme/colors';
import type { EarningSummary, EarningTransaction } from '../../src/types/earnings';
import { useEarningSummary, useEarningTransactions } from '../../src/services/queries/useEarnings';
import { formatCurrency } from '../../src/utils/format';
import { localeTagFor } from '../../src/services/settings';
import { useMemo, useState } from 'react';

type BillingTab = 'today' | 'all';

/** E1 §3.3 日期分组桶：今日/昨日/更早（「全部账单」tab） */
type TxGroup = { key: 'today' | 'yesterday' | 'earlier'; items: EarningTransaction[] };

/**
 * E1 §3.4 方案 A：交易类型徽标——HistoryItem 通用 icon 能力渲染（审查 P3-2：
 * 原方案「HistoryItem 不动」表述已按实施修正，icon 非业务耦合）。配色钉死真实
 * token（原型 v2 token 对照，原型 --success-bg/--warning-bg 是幽灵 token 已废）：
 *   deliveryFee → rider 图标（底 status-done-bg / 图标 colors.statusDoneText）
 *   bonus       → gift 图标（底 warn-bg / 图标 colors.warnText）
 *   withdrawal  → bank 图标（底 surface-container-high / 图标 colors.textMuted）
 * 图标色走 AppIcon color prop（colorByClass 不含 status/warn 系 token）。
 */
const txBadgeMeta: Record<
  EarningTransaction['type'],
  {
    icon: 'rider' | 'gift' | 'bank';
    circleClass: string;
    iconColor: string;
    titleKey: TranslationKey;
  }
> = {
  deliveryFee: {
    icon: 'rider',
    circleClass: 'bg-status-done-bg',
    iconColor: colors.statusDoneText,
    titleKey: 'earnings.tx.deliveryFee',
  },
  bonus: {
    icon: 'gift',
    circleClass: 'bg-warn-bg',
    iconColor: colors.warnText,
    titleKey: 'earnings.tx.bonus',
  },
  withdrawal: {
    icon: 'bank',
    circleClass: 'bg-surface-container-high',
    iconColor: colors.textMuted,
    titleKey: 'earnings.tx.withdrawal',
  },
};

export default function EarningsPage() {
  const router = useRouter();
  const { t, language } = useTranslation();
  const goBack = useGoBack('/(main)/profile');
  // E1 §3.1 三态：移除 transactions `= []` 默认值（loading 与 empty 由 QueryBoundary 分流，
  // 不再混入「暂无交易」）
  const {
    data: summary,
    isLoading: summaryLoading,
    isError: summaryError,
    refetch: refetchSummary,
  } = useEarningSummary();
  const {
    data: transactions,
    isLoading: txLoading,
    isError: txError,
    refetch: refetchTx,
  } = useEarningTransactions();
  const [billingTab, setBillingTab] = useState<BillingTab>('today');

  // C-P2-10: 过滤/分桶 useMemo——父级任意 state（tab 切换等）重渲染时不重复
  //   遍历交易列表；startOfDay 收进 memo 回调，依赖 transactions/billingTab/t
  const { visibleTransactions, groups } = useMemo(() => {
    // TODO: 后端按时间过滤；当前前端按 createdAt 是否在今天内筛选
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfYesterday = startOfDay - 24 * 60 * 60 * 1000;

    const visible =
      billingTab === 'today'
        ? (transactions ?? []).filter((tx) => new Date(tx.createdAt).getTime() >= startOfDay)
        : (transactions ?? []);

    /**
     * E1 §3.3 日期分组：「全部账单」按 今日/昨日/更早 分组；「今日账单」单组
     * （全是今天，组头即区块标题）。transactions service 层已按 createdAt 降序，
     * 顺序遍历按桶收集即保持组内时序；降序遍历下组顺序天然是 今日→昨日→更早。
     */
    const result: (TxGroup & { label: string })[] = [];
    if (billingTab === 'today') {
      result.push({ key: 'today', label: t('earnings.today'), items: visible });
    } else {
      let todayGroup: TxGroup | null = null;
      let yesterdayGroup: TxGroup | null = null;
      let earlierGroup: TxGroup | null = null;
      for (const tx of visible) {
        const ts = new Date(tx.createdAt).getTime();
        if (ts >= startOfDay) {
          todayGroup ??= { key: 'today', items: [] };
          todayGroup.items.push(tx);
        } else if (ts >= startOfYesterday) {
          yesterdayGroup ??= { key: 'yesterday', items: [] };
          yesterdayGroup.items.push(tx);
        } else {
          earlierGroup ??= { key: 'earlier', items: [] };
          earlierGroup.items.push(tx);
        }
      }
      if (todayGroup) result.push({ ...todayGroup, label: t('earnings.today') });
      if (yesterdayGroup) result.push({ ...yesterdayGroup, label: t('common.yesterday') });
      if (earlierGroup) result.push({ ...earlierGroup, label: t('common.earlier') });
    }
    return { visibleTransactions: visible, groups: result };
    // C-P2-10 依赖稳定性（审查 P1-1/P2-2）：t 每渲染新建不能进 deps——改 language（同 tasks.tsx 先例）
    // 原因：t 每渲染新建（useTranslation.ts:48），deps 用 language 替代（语言不变 t 行为等价，t 仅在回调内消费）——审查 P1-1 拍板
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [billingTab, transactions, language]);

  const currency = t('common.currency');

  /** E1 §3.5：按 tx.type 生成 i18n 描述（替代 mock 英文 description 直出） */
  const txTitle = (tx: EarningTransaction): string => {
    if (tx.type === 'deliveryFee') {
      // orderId 可选：无单号退化为占位 —（mock withdrawal 之外的 real 数据兜底）
      return t('earnings.tx.deliveryFee', { orderId: tx.orderId ?? '—' });
    }
    return t(txBadgeMeta[tx.type].titleKey);
  };

  return (
    <View className="flex-1 bg-background">
      <View className="relative flex-row items-center justify-center px-5 pb-4 pt-6">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          className="absolute left-5 h-10 w-10 items-center justify-center rounded-full active:bg-surface-variant"
          onPress={() => void goBack()}
        >
          <AppIcon className="text-2xl text-on-surface" name="chevronLeft" size={28} />
        </Pressable>
        <Text className="text-2xl font-bold text-on-surface">{t('earnings.title')}</Text>
      </View>

      <ScrollView className="flex-1" contentContainerClassName="px-5 pb-24">
        {/* 批1 T6（D5）：FORCE_MOCK 退役 → 只读占位分支删除，直接走真实接线。
            E1 §3.1.A：summary 三态（summary 骨架变体）。isEmpty 恒 false——
            summary 是单对象非数组，走 loading/error/data 三分支 */}
        <QueryBoundary<EarningSummary>
          data={summary}
          isLoading={summaryLoading}
          isError={summaryError}
          isEmpty={() => false}
          errorTitle={t('common.loadError.title')}
          errorMessage={t('common.loadError.desc')}
          retryLabel={t('common.retry')}
          emptyTitle={t('earnings.title')}
          skeleton="summary"
          onRetry={() => void refetchSummary()}
        >
          {(s) => (
            <EarningCard
              balance={formatCurrency(s.availableBalance, currency)}
              balanceLabel={t('earnings.balanceLabel')}
              /* 20261129 方案A：今日卡从 today（T+1 结算恒 0）改 estimatedToday（实时预计，
                 后端当日 DELIVERED × deliveryFee 直算）——骑手送达即可见收入 */
              depositAmount={formatCurrency(s.estimatedTodayEarnings, currency)}
              depositLabel={t('earnings.estimatedToday')}
              paidLabel={t('earnings.estimatedBadge')}
              unsettledLabel={t('earnings.unsettled')}
            />
          )}
        </QueryBoundary>

        {/* 批1 T6（D5）：结算节奏提示——只说「今日收入次日到账」，不承诺提现 T+1。
            20261129 方案A：今日卡已改实时预计口径，提示补充「预计收入」语义 */}
        <Text className="mt-3 text-xs leading-4 text-on-surface-variant">
          {t('earnings.settleHint')}
        </Text>

        <View className="mt-6">
          <Button
            className="h-12 bg-primary-container"
            onPress={() => router.push('/earnings/withdraw')}
          >
            {t('earnings.withdraw')}
          </Button>
        </View>

        <View className="mt-8">
          <View className="mb-4 flex-row border-b border-surface-container-high">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('earnings.todayBilling')}
              accessibilityState={{ selected: billingTab === 'today' }}
              className={`border-b-2 px-1 pb-2 ${billingTab === 'today' ? 'border-primary' : 'border-transparent'}`}
              onPress={() => setBillingTab('today')}
            >
              <Text
                className={`text-xl font-semibold ${billingTab === 'today' ? 'text-primary' : 'text-on-surface-variant'}`}
              >
                {t('earnings.todayBilling')}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('earnings.allBilling')}
              accessibilityState={{ selected: billingTab === 'all' }}
              className={`ml-6 border-b-2 px-1 pb-2 ${billingTab === 'all' ? 'border-primary' : 'border-transparent'}`}
              onPress={() => setBillingTab('all')}
            >
              <Text
                className={`text-xl font-semibold ${billingTab === 'all' ? 'text-primary' : 'text-on-surface-variant'}`}
              >
                {t('earnings.allBilling')}
              </Text>
            </Pressable>
          </View>

          {/* E1 §3.1.B：transactions 三态（list 骨架 + 独立 error 重试 + isEmpty 空态） */}
          <QueryBoundary<EarningTransaction[]>
            data={visibleTransactions}
            isLoading={txLoading}
            isError={txError}
            isEmpty={(list) => list.length === 0}
            errorTitle={t('common.loadError.title')}
            errorMessage={t('common.loadError.desc')}
            retryLabel={t('common.retry')}
            emptyTitle={t('earnings.noTransactions')}
            skeleton="list"
            onRetry={() => void refetchTx()}
          >
            {() => (
              <View className="gap-4">
                {/* E1 §3.2：区块标题随 tab 动态（today→「今日」/ all→「全部账单」），
                修原 :80 写死 earnings.today、切「全部」仍显「今日」bug */}
                <Text className="pt-2 text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                  {billingTab === 'today' ? t('earnings.today') : t('earnings.allBilling')}
                </Text>
                {groups.map((group, groupIndex) => (
                  <View key={group.key}>
                    {/* 「全部账单」多分组时组头标注今日/昨日/更早；第一组头与区块标题
                    同文案（今日）会重复——单分组不叠头，多分组从第二组起显示组头 */}
                    {groups.length > 1 && groupIndex > 0 ? (
                      <Text className="pb-2 text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                        {group.label}
                      </Text>
                    ) : null}
                    {group.items.map((tx) => {
                      const meta = txBadgeMeta[tx.type];
                      return (
                        <View key={tx.id} className="gap-1">
                          <HistoryItem
                            amount={formatCurrency(tx.amount, currency, { sign: true })}
                            icon={{
                              name: meta.icon,
                              circleClass: meta.circleClass,
                              color: meta.iconColor,
                              label: txTitle(tx),
                            }}
                            positive={tx.amount >= 0}
                            time={new Date(tx.createdAt).toLocaleTimeString(
                              localeTagFor(language),
                              {
                                hour: '2-digit',
                                minute: '2-digit',
                              },
                            )}
                            title={txTitle(tx)}
                          />
                          {/* 批1 T6：DISPUTED 行标注「争议中，未计入余额」（后端不计入 availableBalance，UI 同步提示） */}
                          {tx.status === 'DISPUTED' ? (
                            <Text className="ml-14 text-xs font-semibold text-status-danger-text">
                              {t('earnings.tx.disputed')}
                            </Text>
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                ))}
              </View>
            )}
          </QueryBoundary>
        </View>
      </ScrollView>
    </View>
  );
}
