/**
 * OutOfStockPolicySheet 组件测试（20261129 缺货策略改版）
 * 三选项渲染 / 选中态勾标 / 点选回调 / SPECIFY 白名单展开勾选 + 空白名单警告。
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { OutOfStockPolicySheet } from './OutOfStockPolicySheet';

const ITEMS = [
  { id: 'c1', name: 'Coffee', defaultSkuId: 'sku-1' },
  { id: 'c2', name: 'Honey', defaultSkuId: 'sku-2' },
];

const setup = (overrides?: Partial<Parameters<typeof OutOfStockPolicySheet>[0]>) => {
  const onPolicyChange = jest.fn();
  const onToggleSku = jest.fn();
  render(
    <ThemeProvider>
      <OutOfStockPolicySheet
        visible
        onClose={jest.fn()}
        policy="ALLOW"
        onPolicyChange={onPolicyChange}
        allowedSkuIds={[]}
        onToggleSku={onToggleSku}
        specifyInvalid={false}
        items={ITEMS}
        {...overrides}
      />
    </ThemeProvider>,
  );
  return { onPolicyChange, onToggleSku };
};

describe('OutOfStockPolicySheet', () => {
  it('渲染三个策略选项（ALLOW/SPECIFY/NONE）', () => {
    setup();
    expect(screen.getByTestId('oos-policy-ALLOW')).toBeTruthy();
    expect(screen.getByTestId('oos-policy-SPECIFY')).toBeTruthy();
    expect(screen.getByTestId('oos-policy-NONE')).toBeTruthy();
  });

  it('点选项触发 onPolicyChange 对应枚举', () => {
    const { onPolicyChange } = setup();
    fireEvent.press(screen.getByTestId('oos-policy-NONE'));
    expect(onPolicyChange).toHaveBeenCalledWith('NONE');
  });

  it('SPECIFY 选中 → 展开白名单选品行，点选回调 onToggleSku', () => {
    const { onToggleSku } = setup({ policy: 'SPECIFY' });
    fireEvent.press(screen.getByTestId('oos-spec-pick-c1'));
    expect(onToggleSku).toHaveBeenCalledWith('sku-1');
  });

  it('specifyInvalid → 显示至少选一项警告', () => {
    setup({ policy: 'SPECIFY', specifyInvalid: true });
    // key 直出（t mock 语义由页面测试覆盖），这里断言警告文本渲染即可
    expect(screen.getByText('checkout.replacement.specifyEmpty')).toBeTruthy();
  });

  it('非 SPECIFY 策略不渲染白名单区', () => {
    setup({ policy: 'ALLOW' });
    expect(screen.queryByTestId('oos-spec-pick-c1')).toBeNull();
  });
});
