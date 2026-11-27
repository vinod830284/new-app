import { z } from 'zod';

/** Same rules as the app (src/features/seller/model/productForm.ts). The server re-validates everything. */
export const LIMITS = {
  titleMin: 3,
  titleMax: 120,
  descriptionMax: 2000,
  variantsMax: 40,
  stockMax: 9999,
  imagesMax: 6,
  imageChars: 400_000,
} as const;

export const SIZE_GROUPS = {
  alpha: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
  waist: ['28', '30', '32', '34', '36', '38', '40'],
  oneSize: ['Free Size'],
} as const;

export function allowedSizes(categoryId: string): readonly string[] {
  if (categoryId === 'cat_jeans') return SIZE_GROUPS.waist;
  if (categoryId === 'cat_sarees') return SIZE_GROUPS.oneSize;
  return SIZE_GROUPS.alpha;
}

/** Dummy-data CDN today; the production CDN host is added with S3 uploads. */
export const IMAGE_HOSTS = ['picsum.photos', 'fastly.picsum.photos'];
const DATA_IMAGE = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/;

export function isAllowedImage(url: string): boolean {
  if (url.length > LIMITS.imageChars) return false;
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

export const productStatus = z.enum(['draft', 'active', 'archived']);

export const productWriteSchema = z
  .object({
    title: z
      .string()
      .transform(value => value.trim().replace(/\s+/g, ' '))
      .pipe(z.string().min(LIMITS.titleMin).max(LIMITS.titleMax)),
    description: z
      .string()
      .transform(value => value.trim())
      .pipe(z.string().max(LIMITS.descriptionMax)),
    categoryId: z.string().min(1).max(100),
    priceMinor: z.number().int().min(1).max(10_000_000),
    variants: z
      .array(
        z.object({
          size: z.string(),
          colour: z.string().regex(/^[A-Za-z ]{2,30}$/),
          stock: z.number().int().min(0).max(LIMITS.stockMax),
        }),
      )
      .min(1)
      .max(LIMITS.variantsMax),
    images: z.array(z.string().refine(isAllowedImage)).max(LIMITS.imagesMax),
    status: productStatus,
    /** "size|colour" → stock the editor loaded (compare-and-set). */
    expectedStock: z.record(z.string(), z.number().int().min(0)).optional(),
  })
  .refine(input => input.variants.every(v => allowedSizes(input.categoryId).includes(v.size)))
  .refine(input => new Set(input.variants.map(v => `${v.size}|${v.colour}`)).size === input.variants.length)
  .refine(input => input.status !== 'active' || input.images.length > 0);

export type ProductWrite = z.infer<typeof productWriteSchema>;
