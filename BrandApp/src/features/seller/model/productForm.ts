import { parseRupees } from './rupees';

/**
 * The seller's product form: what is allowed, as pure functions shared by the screen (fast feedback)
 * and the repository (the "server", which re-validates everything).
 */
export const LIMITS = {
  titleMin: 3,
  titleMax: 120,
  descriptionMax: 2000,
  variantsMax: 40,
  stockMax: 9999,
  imagesMax: 6,
  /** A stored photo (JPEG data URI) may not exceed this many characters (~300 KB). */
  imageChars: 400_000,
} as const;

/** Size options per category (the seller picks from these; buyers filter on them). */
export const SIZE_GROUPS = {
  alpha: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
  waist: ['28', '30', '32', '34', '36', '38', '40'],
  oneSize: ['Free Size'],
} as const;
export type SizeGroup = keyof typeof SIZE_GROUPS;

export function sizeGroupFor(categoryId: string): SizeGroup {
  if (categoryId === 'cat_jeans') return 'waist';
  if (categoryId === 'cat_sarees') return 'oneSize';
  return 'alpha';
}

export type ProductStatus = 'draft' | 'active' | 'archived';

export interface VariantInput {
  size: string;
  colour: string;
  stock: number;
}

/** What the form holds (price is text as typed). */
export interface ProductDraft {
  title: string;
  description: string;
  categoryId: string;
  price: string;
  variants: VariantInput[];
  images: string[];
}

/** What the repository stores. */
export interface ProductInput extends Omit<ProductDraft, 'price'> {
  priceMinor: number;
}

export type ProductErrorKey =
  | 'sellerProduct.errors.title'
  | 'sellerProduct.errors.description'
  | 'sellerProduct.errors.category'
  | 'sellerProduct.errors.price'
  | 'sellerProduct.errors.variants'
  | 'sellerProduct.errors.stock'
  | 'sellerProduct.errors.images'
  | 'sellerProduct.errors.publishNeedsImage';
export type ProductErrors = Partial<
  Record<'title' | 'description' | 'categoryId' | 'price' | 'variants' | 'images', ProductErrorKey>
>;

/**
 * Accepted photos: our image hosts over https, or a JPEG/PNG data URI whose BYTES really are JPEG/PNG
 * (base64 of the file signature: JPEG FF D8 FF → "/9j/", PNG 89 50 4E 47 → "iVBORw0KGgo").
 * A seller's own host would let them track buyers' IPs (Phase 8 security review R7).
 */
export const IMAGE_HOSTS = ['picsum.photos', 'fastly.picsum.photos']; // dummy-data CDN; backend: our CDN
const DATA_IMAGE = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/;

function isAllowedImage(url: string): boolean {
  const data = DATA_IMAGE.exec(url);
  if (data) {
    const [, type, payload] = data;
    return type === 'jpeg' ? payload!.startsWith('/9j/') : payload!.startsWith('iVBORw0KGgo');
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && IMAGE_HOSTS.includes(parsed.hostname);
  } catch {
    return false;
  }
}

/** Validates for saving (`status`: publishing additionally needs a photo). */
export function validateProduct(
  draft: ProductDraft,
  status: ProductStatus,
  knownCategoryIds: readonly string[],
): { ok: true; input: ProductInput } | { ok: false; errors: ProductErrors } {
  const errors: ProductErrors = {};
  const title = draft.title.trim().replace(/\s+/g, ' ');
  const description = draft.description.trim();
  if (title.length < LIMITS.titleMin || title.length > LIMITS.titleMax) {
    errors.title = 'sellerProduct.errors.title';
  }
  if (description.length > LIMITS.descriptionMax)
    errors.description = 'sellerProduct.errors.description';
  if (!knownCategoryIds.includes(draft.categoryId))
    errors.categoryId = 'sellerProduct.errors.category';
  const priceMinor = parseRupees(draft.price);
  if (priceMinor === null) errors.price = 'sellerProduct.errors.price';

  const allowedSizes: readonly string[] = SIZE_GROUPS[sizeGroupFor(draft.categoryId)];
  const keys = new Set<string>();
  const variantsValid =
    draft.variants.length >= 1 &&
    draft.variants.length <= LIMITS.variantsMax &&
    draft.variants.every(v => {
      const key = `${v.size}|${v.colour}`;
      const fresh = !keys.has(key);
      keys.add(key);
      return fresh && allowedSizes.includes(v.size) && /^[A-Za-z ]{2,30}$/.test(v.colour);
    });
  if (!variantsValid) errors.variants = 'sellerProduct.errors.variants';
  else if (
    !draft.variants.every(
      v => Number.isInteger(v.stock) && v.stock >= 0 && v.stock <= LIMITS.stockMax,
    )
  ) {
    errors.variants = 'sellerProduct.errors.stock';
  }

  if (
    draft.images.length > LIMITS.imagesMax ||
    !draft.images.every(url => url.length <= LIMITS.imageChars && isAllowedImage(url))
  ) {
    errors.images = 'sellerProduct.errors.images';
  } else if (status === 'active' && draft.images.length === 0) {
    errors.images = 'sellerProduct.errors.publishNeedsImage';
  }

  if (Object.keys(errors).length || priceMinor === null) return { ok: false, errors };
  return {
    ok: true,
    input: {
      title,
      description,
      categoryId: draft.categoryId,
      priceMinor,
      variants: draft.variants,
      images: draft.images,
    },
  };
}
