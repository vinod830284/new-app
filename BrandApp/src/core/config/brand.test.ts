import {
  appScheme,
  appSchemeFor,
  applicationIdFor,
  brand,
  brandSchema,
  deepLinkHostFor,
} from './brand';

describe('brand config', () => {
  it('is valid', () => {
    expect(() => brandSchema.parse(brand)).not.toThrow();
  });

  it('derives per-environment hosts and the URL scheme', () => {
    expect(deepLinkHostFor('production')).toBe(brand.webHost);
    expect(deepLinkHostFor('staging')).toBe(`staging.${brand.webHost}`);
    expect(applicationIdFor('staging')).toBe(`${brand.applicationId}.staging`);
    expect(applicationIdFor('production')).toBe(brand.applicationId);
    expect(appSchemeFor('production')).toBe(`${brand.urlScheme}://`);
    expect(appSchemeFor('qa')).toBe(`${brand.urlScheme}-qa://`);
    expect(appScheme).toBe(`${brand.urlScheme}-dev://`); // jest runs as development
  });
});
