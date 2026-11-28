import { deriveSubtotal } from '../orderMath';

describe('deriveSubtotal', () => {
  it('正常三项：totalPrice + discount - deliveryFee', () => {
    expect(deriveSubtotal({ totalPrice: 20, discountAmount: 2, deliveryFee: 5 })).toBe(17);
  });
  it('缺省折扣/运费按 0 处理', () => {
    expect(deriveSubtotal({ totalPrice: 20 })).toBe(20);
  });
  it('Math.max(0) 防负：运费 > 商品小计显示 0 而非负数', () => {
    expect(deriveSubtotal({ totalPrice: 3, discountAmount: 0, deliveryFee: 5 })).toBe(0);
  });
});
