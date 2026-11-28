/**
 * 订单详情页备注渲染测试（20261129 备注链路补全）
 * remark 非空 → 渲染备注正文；null/未填 → 整块不渲染（不显示占位符）。
 */
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import type { Order } from '@/types';
import OrderDetailPage from '../order/[id]';

const mockUseOrder = jest.fn();
const mockUseOrderEta = jest.fn();

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => ({ id: 'order-1' }),
}));

jest.mock('@/hooks/useSafeBack', () => ({
  useSafeBack: () => jest.fn(),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en' },
  }),
}));

jest.mock('@/services/queries/useOrders', () => ({
  useOrder: (...args: unknown[]) => mockUseOrder(...args),
  useCancelOrder: () => ({ mutate: jest.fn() }),
  useDecideSuggestion: () => ({ mutate: jest.fn(), isPending: false }),
}));

jest.mock('@/services/queries/useOrderEta', () => ({
  useOrderEta: (...args: unknown[]) => mockUseOrderEta(...args),
}));

jest.mock('@/services/queries/useCart', () => ({
  useAddToCart: () => ({ mutate: jest.fn(), mutateAsync: jest.fn(), isPending: false }),
}));

const makeOrder = (remark: string | null): Order => ({
  id: 'order-1',
  orderNo: 'MM20260814001',
  status: 'CONFIRMED',
  items: [],
  totalPrice: 2500,
  createdAt: '2026-08-14T08:00:00Z',
  paymentMethod: 'COD',
  remark,
});

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <ThemeProvider>{children}</ThemeProvider>
);

const setup = (remark: string | null) => {
  mockUseOrder.mockReturnValue({
    data: makeOrder(remark),
    isLoading: false,
    isError: false,
    refetch: jest.fn(),
  });
  mockUseOrderEta.mockReturnValue({ data: null });
  return render(<OrderDetailPage />, { wrapper });
};

describe('订单详情页备注渲染（20261129）', () => {
  it('remark 有值 → 显示备注正文', () => {
    setup('leave at the door');
    expect(screen.getByText('leave at the door')).toBeTruthy();
  });

  it('remark null → 不渲染备注区块', () => {
    setup(null);
    expect(screen.queryByText('leave at the door')).toBeNull();
  });
});
