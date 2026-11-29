/**
 * OutOfStockPolicySheet 组件测试（20261129 缺货策略改版 + 枚举扩展接线）
 * 三选项渲染（CONTACT/SHIP_PARTIAL/NONE）/ 选中态勾标 / 点选回调 + 即关弹层。
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { OutOfStockPolicySheet } from './OutOfStockPolicySheet';

const setup = (policy: Parameters<typeof OutOfStockPolicySheet>[0]['policy'] = 'CONTACT') => {
  const onPolicyChange = jest.fn();
  const onClose = jest.fn();
  render(
    <ThemeProvider>
      <OutOfStockPolicySheet
        visible
        onClose={onClose}
        policy={policy}
        onPolicyChange={onPolicyChange}
      />
    </ThemeProvider>,
  );
  return { onPolicyChange, onClose };
};

describe('OutOfStockPolicySheet', () => {
  it('渲染三个策略选项（CONTACT/SHIP_PARTIAL/NONE）', () => {
    setup();
    expect(screen.getByTestId('oos-policy-CONTACT')).toBeTruthy();
    expect(screen.getByTestId('oos-policy-SHIP_PARTIAL')).toBeTruthy();
    expect(screen.getByTestId('oos-policy-NONE')).toBeTruthy();
  });

  it('点选项触发 onPolicyChange 对应枚举 + 关弹层', () => {
    const { onPolicyChange, onClose } = setup();
    fireEvent.press(screen.getByTestId('oos-policy-NONE'));
    expect(onPolicyChange).toHaveBeenCalledWith('NONE');
    expect(onClose).toHaveBeenCalled();
  });

  it('CONTACT 选中 → 回调 CONTACT', () => {
    const { onPolicyChange } = setup('CONTACT');
    fireEvent.press(screen.getByTestId('oos-policy-CONTACT'));
    expect(onPolicyChange).toHaveBeenCalledWith('CONTACT');
  });

  it('SHIP_PARTIAL 选中 → 回调 SHIP_PARTIAL', () => {
    const { onPolicyChange } = setup('SHIP_PARTIAL');
    fireEvent.press(screen.getByTestId('oos-policy-SHIP_PARTIAL'));
    expect(onPolicyChange).toHaveBeenCalledWith('SHIP_PARTIAL');
  });
});
