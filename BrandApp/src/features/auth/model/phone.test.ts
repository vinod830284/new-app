import { formatPhone, isE164, maskPhone, nationalDigits, toE164 } from './phone';

const india = { iso: 'IN', dialCode: '+91', nationalNumberLength: 10, name: 'India' };

describe('phone helpers', () => {
  it('normalises what people type or paste into E.164', () => {
    expect(toE164(india, '98765 43210')).toBe('+919876543210');
    expect(toE164(india, '098765-43210')).toBe('+919876543210');
    expect(toE164(india, '98765')).toBeNull();
    expect(toE164(india, '98765432101')).toBeNull();
    expect(nationalDigits('(0) 98-76')).toBe('9876');
  });

  it('validates E.164 strictly', () => {
    expect(isE164('+919876543210')).toBe(true);
    for (const bad of ['919876543210', '+0919', '+91 98765', "+91'--"]) {
      expect(isE164(bad)).toBe(false);
    }
  });

  it('formats and masks for display', () => {
    expect(formatPhone('+919876543210', india)).toBe('+91 98765 43210');
    expect(formatPhone('+919876543210')).toBe('+91 98765 43210'); // default market
    expect(formatPhone('+14155550123')).toBe('+14155550123'); // unknown: unchanged
    expect(maskPhone('+919876543210')).toBe('+••••••••3210');
  });
});
