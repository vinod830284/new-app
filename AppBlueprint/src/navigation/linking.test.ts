import { isAllowedDeepLink, parseProductId } from './linking';

describe('isAllowedDeepLink', () => {
  it.each([
    ['appblueprint://products/1', true],
    ['https://app.test/products/1', true],
    ['https://APP.test', true],
    ['https://app.test.evil.com/products/1', false],
    ['https://evil.com/?redirect=https://app.test', false],
    ['http://app.test/products/1', false], // https only
    // eslint-disable-next-line no-script-url -- asserting that script URLs are rejected
    ['javascript:alert(1)', false],
  ])('%s → %s', (url, expected) => {
    expect(isAllowedDeepLink(url, 'app.test')).toBe(expected);
  });
});

describe('parseProductId', () => {
  it('accepts positive integers only', () => {
    expect(parseProductId('42')).toBe(42);
    expect(parseProductId('abc')).toBeNaN();
    expect(parseProductId('1;drop')).toBeNaN();
    expect(parseProductId('99999999999999')).toBeNaN();
  });
});
