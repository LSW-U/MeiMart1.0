import React from 'react';
import { render } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { SummaryRow } from './SummaryRow';

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <ThemeProvider>{children}</ThemeProvider>
);

describe('SummaryRow', () => {
  it('渲染 label 与 value', () => {
    const { getByText } = render(<SummaryRow label="Subtotal" value="$17.00" />, { wrapper });
    expect(getByText('Subtotal')).toBeTruthy();
    expect(getByText('$17.00')).toBeTruthy();
  });
  it('自定义 color 透传到 label 与 value', () => {
    const { getByText } = render(<SummaryRow label="Discount" value="-$2.00" color="#137a3a" />, {
      wrapper,
    });
    for (const el of [getByText('Discount'), getByText('-$2.00')]) {
      expect(el.props.style).toEqual(
        expect.arrayContaining([expect.objectContaining({ color: '#137a3a' })]),
      );
    }
  });
});
