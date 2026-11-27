import { displayOrderNumber } from './orderMessages';
import {
  computeTotals,
  FREE_SHIPPING_THRESHOLD_MINOR,
  lineTotalMinor,
  MAX_QUANTITY,
  SHIPPING_FEE_MINOR,
} from './pricing';

describe('pricing (integer paise)', () => {
  it('multiplies and sums exactly, where floating point would drift', () => {
    // 0.1 + 0.2 style traps: ₹0.10 × 3 and ₹0.20 × 1 must be exactly ₹0.50.
    expect(
      computeTotals([
        { unitPriceMinor: 10, quantity: 3 },
        { unitPriceMinor: 20, quantity: 1 },
      ]).subtotalMinor,
    ).toBe(50);
    expect(lineTotalMinor({ unitPriceMinor: 129_999, quantity: 3 })).toBe(389_997);
  });

  it('charges shipping below the threshold and not at or above it', () => {
    const below = computeTotals([
      { unitPriceMinor: FREE_SHIPPING_THRESHOLD_MINOR - 1, quantity: 1 },
    ]);
    expect(below).toMatchObject({
      shippingMinor: SHIPPING_FEE_MINOR,
      totalMinor: FREE_SHIPPING_THRESHOLD_MINOR - 1 + SHIPPING_FEE_MINOR,
      freeShippingRemainingMinor: 1,
    });
    const at = computeTotals([{ unitPriceMinor: FREE_SHIPPING_THRESHOLD_MINOR, quantity: 1 }]);
    expect(at).toMatchObject({ shippingMinor: 0, freeShippingRemainingMinor: 0 });
  });

  it('an empty cart costs nothing (no shipping)', () => {
    expect(computeTotals([])).toEqual({
      itemCount: 0,
      subtotalMinor: 0,
      shippingMinor: 0,
      totalMinor: 0,
      freeShippingRemainingMinor: 0,
    });
  });

  it('counts items across lines', () => {
    expect(
      computeTotals([
        { unitPriceMinor: 1, quantity: 2 },
        { unitPriceMinor: 1, quantity: 3 },
      ]).itemCount,
    ).toBe(5);
  });

  it.each([
    [{ unitPriceMinor: 10.5, quantity: 1 }],
    [{ unitPriceMinor: -1, quantity: 1 }],
    [{ unitPriceMinor: 100, quantity: 0 }],
    [{ unitPriceMinor: 100, quantity: 1.5 }],
    [{ unitPriceMinor: 100, quantity: MAX_QUANTITY + 1 }],
    [{ unitPriceMinor: Number.MAX_SAFE_INTEGER, quantity: 2 }],
  ])('rejects invalid money or quantities: %j', line => {
    expect(() => computeTotals([line])).toThrow(RangeError);
  });
});

describe('display helpers', () => {
  it('shows a short order number', () => {
    expect(displayOrderNumber('ord_116a9396b07f1ab6')).toBe('#B07F1AB6');
  });
});
