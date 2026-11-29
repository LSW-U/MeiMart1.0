/**
 * RemarkSheet 组件测试（20261130 备注摘要行 + 弹层改版）
 * 草稿快照 / 保存回写 + 关闭 / 直接关闭丢草稿 / 字数上限。
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { RemarkSheet } from './RemarkSheet';

const setup = (value = '') => {
  const onChange = jest.fn();
  const onClose = jest.fn();
  render(
    <ThemeProvider>
      <RemarkSheet visible onClose={onClose} value={value} onChange={onChange} />
    </ThemeProvider>,
  );
  return { onChange, onClose };
};

describe('RemarkSheet', () => {
  it('打开时快照已有备注到输入框', () => {
    setup('放门口');
    expect(screen.getByTestId('remark-input').props.value).toBe('放门口');
  });

  it('点保存：回写 onChange（trim 后）并调用 onClose', () => {
    const { onChange, onClose } = setup();
    fireEvent.changeText(screen.getByTestId('remark-input'), '  无需联系  ');
    fireEvent.press(screen.getByTestId('remark-save'));
    expect(onChange).toHaveBeenCalledWith('无需联系');
    expect(onClose).toHaveBeenCalled();
  });

  it('输入超 200 字被截断', () => {
    setup();
    const long = 'x'.repeat(250);
    fireEvent.changeText(screen.getByTestId('remark-input'), long);
    expect(screen.getByTestId('remark-input').props.value).toHaveLength(200);
  });

  // 20261130 快捷备注 chips
  it('渲染 4 个快捷预设 chip，点击直接填入输入框', () => {
    setup();
    for (const key of ['door', 'frontDesk', 'noCall', 'callFirst']) {
      expect(screen.getByTestId(`remark-preset-${key}`)).toBeTruthy();
    }
    fireEvent.press(screen.getByTestId('remark-preset-door'));
    // 覆盖式填入：输入框值 = 预设文案（t mock 返回 key 本身）
    expect(screen.getByTestId('remark-input').props.value).toBe('checkout.remark.presets.door');
  });

  it('点击已选中的 chip 再点一次清空恢复', () => {
    setup();
    const chip = screen.getByTestId('remark-preset-door');
    fireEvent.press(chip);
    expect(screen.getByTestId('remark-input').props.value).toBeTruthy();
    fireEvent.press(chip);
    expect(screen.getByTestId('remark-input').props.value).toBe('');
  });
});
