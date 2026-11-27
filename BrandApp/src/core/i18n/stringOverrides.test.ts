import i18next, { applyStringOverrides, translateDynamic } from './i18n';

afterEach(() => applyStringOverrides({}));

describe('API string overrides', () => {
  it('overrides bundled text, adds new keys, and reverts when removed', () => {
    applyStringOverrides({ en: { 'tabs.shop': 'Discover', 'promo.banner': 'Free shipping' } });
    expect(i18next.t('tabs.shop')).toBe('Discover');
    expect(translateDynamic('promo.banner')).toBe('Free shipping');

    applyStringOverrides({ en: {} });
    expect(i18next.t('tabs.shop')).toBe('Shop');
    expect(translateDynamic('promo.banner', 'fallback')).toBe('fallback');
  });

  it('never replaces a whole section or touches prototypes', () => {
    applyStringOverrides({
      en: { tabs: 'oops', '__proto__.polluted': 'x', 'common.loading.deeper': 'x' },
    });
    expect(i18next.t('tabs.shop')).toBe('Shop');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(i18next.t('common.loading')).toBe('Loading…');
  });

  it('cannot replace inherited built-ins (keys like hasOwnProperty.call / toString.call)', () => {
    applyStringOverrides({
      en: {
        'hasOwnProperty.call': 'x',
        'toString.call': 'x',
        'common.hasOwnProperty': 'x',
        'valueOf.apply': 'x',
      },
    });
    // Built-ins still work everywhere.
    expect(Object.prototype.hasOwnProperty.call({ a: 1 }, 'a')).toBe(true);
    expect(typeof Object.prototype.toString.call).toBe('function');
    expect(typeof ({} as { valueOf: () => unknown }).valueOf.apply).toBe('function');
    expect(i18next.t('common.loading')).toBe('Loading…');
  });

  it('keeps interpolation working in overridden text', () => {
    applyStringOverrides({ en: { 'shop.bySeller': 'from {{seller}}' } });
    expect(i18next.t('shop.bySeller', { seller: 'Indigo' })).toBe('from Indigo');
  });
});
