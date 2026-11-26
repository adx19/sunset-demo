import { describe, expect, it, vi } from 'vitest';
import { SHIPPING_FEE, orderTotal } from './pricing';

// The SDK has no flags before init(); tests run with an empty, loaded flag set.
vi.mock('@flagsmith/flagsmith', () => ({
  default: { getAllFlags: () => ({}), getValue: () => null, hasFeature: () => false },
}));

const cents = (n: number) => Math.round(n * 100);

describe('orderTotal', () => {
  it.each([0, 19.99, 49, 98])(
    'never charges less than the subtotal or more than one fee (%s)',
    (s) => {
      const total = orderTotal(s);
      expect(cents(total)).toBeGreaterThanOrEqual(cents(s));
      expect(cents(total)).toBeLessThanOrEqual(cents(s + SHIPPING_FEE));
    },
  );

  it('returns whole cents', () => {
    for (const s of [0, 19.99, 49, 147]) {
      const total = orderTotal(s);
      expect(total * 100).toBeCloseTo(cents(total), 6);
    }
  });

  it('charges a flat shipping fee, whatever the order size', () => {
    expect(orderTotal(98) - orderTotal(49)).toBeCloseTo(49, 6);
  });
});
