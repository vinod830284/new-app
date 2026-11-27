import { LIMITS, validateProduct, type ProductDraft } from './productForm';

const CATEGORIES = ['cat_kurtas', 'cat_jeans'];
const draft: ProductDraft = {
  title: '  Indigo   Cotton Kurta ',
  description: 'Hand block printed.',
  categoryId: 'cat_kurtas',
  price: '1,299',
  variants: [
    { size: 'M', colour: 'Navy', stock: 5 },
    { size: 'L', colour: 'Navy', stock: 0 },
  ],
  images: ['https://picsum.photos/seed/x/600/800'],
};

describe('validateProduct', () => {
  it('normalises and converts the price to paise', () => {
    const result = validateProduct(draft, 'active', CATEGORIES);
    expect(result).toMatchObject({
      ok: true,
      input: { title: 'Indigo Cotton Kurta', priceMinor: 129_900 },
    });
  });

  it('a draft may have no photos; publishing needs one', () => {
    expect(validateProduct({ ...draft, images: [] }, 'draft', CATEGORIES).ok).toBe(true);
    expect(validateProduct({ ...draft, images: [] }, 'active', CATEGORIES)).toMatchObject({
      ok: false,
      errors: { images: 'sellerProduct.errors.publishNeedsImage' },
    });
  });

  it('rejects sizes outside the category, duplicates, bad stock and unknown categories', () => {
    expect(
      validateProduct(
        { ...draft, variants: [{ size: '32', colour: 'Navy', stock: 1 }] },
        'draft',
        CATEGORIES,
      ),
    ).toMatchObject({ ok: false, errors: { variants: 'sellerProduct.errors.variants' } });
    expect(
      validateProduct(
        { ...draft, variants: [draft.variants[0]!, draft.variants[0]!] },
        'draft',
        CATEGORIES,
      ),
    ).toMatchObject({ ok: false });
    expect(
      validateProduct(
        { ...draft, variants: [{ size: 'M', colour: 'Navy', stock: -1 }] },
        'draft',
        CATEGORIES,
      ),
    ).toMatchObject({ ok: false, errors: { variants: 'sellerProduct.errors.stock' } });
    expect(validateProduct({ ...draft, categoryId: 'cat_x' }, 'draft', CATEGORIES).ok).toBe(false);
  });

  it('only accepts https URLs or bounded JPEG/PNG data URIs as photos', () => {
    for (const bad of [
      'http://picsum.photos/1.jpg',
      'https://tracker.example.com/1.jpg', // not our image host
      // eslint-disable-next-line no-script-url -- asserting that script URLs are rejected
      'javascript:alert(1)',
      'data:text/html;base64,AAAA',
      'data:image/jpeg;base64,PHN2Zz48L3N2Zz4=', // "<svg></svg>" labelled as JPEG
    ]) {
      expect(validateProduct({ ...draft, images: [bad] }, 'draft', CATEGORIES).ok).toBe(false);
    }
    const huge = `data:image/jpeg;base64,/9j/${'A'.repeat(LIMITS.imageChars)}`;
    expect(validateProduct({ ...draft, images: [huge] }, 'draft', CATEGORIES).ok).toBe(false);
    expect(
      validateProduct(
        { ...draft, images: ['data:image/jpeg;base64,/9j/4AAQ'] },
        'draft',
        CATEGORIES,
      ).ok,
    ).toBe(true);
  });
});
