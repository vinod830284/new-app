import { formatRupeesInput, MAX_PRICE_MINOR, parseRupees } from './rupees';

describe('parseRupees (string → integer paise, no floats)', () => {
  it.each([
    ['1299', 129_900],
    ['1,299', 129_900],
    ['₹ 1,299.50', 129_950],
    ['1299.5', 129_950],
    ['0.10', null], // below ₹1
    ['1', 100],
    ['1299.99', 129_999], // parseFloat * 100 would give 129998.99999999999
    ['100000', MAX_PRICE_MINOR],
  ])('%s → %s', (input, expected) => {
    expect(parseRupees(input)).toBe(expected);
  });

  it.each(['', '-5', '12.345', 'abc', '1e3', '100001', '1.2.3', '١٢٣'])('rejects %j', input => {
    expect(parseRupees(input)).toBeNull();
  });

  it('round-trips with the input formatter', () => {
    for (const minor of [100, 129_900, 129_950, 129_905, MAX_PRICE_MINOR]) {
      expect(parseRupees(formatRupeesInput(minor))).toBe(minor);
    }
  });
});
