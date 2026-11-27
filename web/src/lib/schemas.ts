import { z } from 'zod';

/** Response contracts (docs/api/openapi.yaml). Every response is validated: a mismatch fails loudly. */
export const money = z.object({ amountMinor: z.number().int().nonnegative(), currency: z.string() });
export type Money = z.infer<typeof money>;

export const user = z.object({
  id: z.string(),
  phone: z.string(),
  displayName: z.string(),
  permissions: z.array(z.string()),
  seller: z.object({ id: z.string(), storeName: z.string(), status: z.string() }).nullable(),
});
export type User = z.infer<typeof user>;

export const authResult = z.object({ user, tokens: z.object({ accessToken: z.string() }) });
export const otpChallenge = z.object({
  challengeId: z.string(),
  phone: z.string(),
  codeLength: z.number().int(),
  expiresAt: z.string(),
  resendAvailableAt: z.string(),
  devCode: z.string().optional(),
});
export type OtpChallenge = z.infer<typeof otpChallenge>;
export const verifyResult = z.union([
  authResult.extend({ status: z.literal('signed_in') }),
  z.object({ status: z.literal('profile_required'), registrationToken: z.string() }),
]);

export const category = z.object({ id: z.string(), slug: z.string(), name: z.string() });
export const productSummary = z.object({
  id: z.string(),
  title: z.string(),
  categoryId: z.string(),
  sellerId: z.string(),
  sellerName: z.string(),
  price: money,
  mrp: money,
  rating: z.object({ average: z.number(), count: z.number().int() }),
  thumbnailUrl: z.string().nullable(),
  inStock: z.boolean(),
});
export type ProductSummary = z.infer<typeof productSummary>;
export const productPage = z.object({ items: z.array(productSummary), nextCursor: z.string().optional() });
export const variant = z.object({
  id: z.string(),
  size: z.string(),
  colour: z.string(),
  sku: z.string(),
  price: money,
  stock: z.number().int(),
});
export const product = productSummary.omit({ thumbnailUrl: true, inStock: true }).extend({
  description: z.string(),
  imageUrls: z.array(z.string()),
  variants: z.array(variant),
  createdAt: z.string(),
});
export type Product = z.infer<typeof product>;
export const productSort = z.enum(['relevance', 'popular', 'newest', 'price_asc', 'price_desc', 'discount']);
export type ProductSort = z.infer<typeof productSort>;

export const facetValue = z.object({ value: z.string(), count: z.number().int().nonnegative() });
export const facets = z.object({
  sizes: z.array(facetValue),
  colours: z.array(facetValue),
  brands: z.array(z.object({ id: z.string(), name: z.string(), count: z.number().int().nonnegative() })),
  priceRange: z.object({ minMinor: z.number(), maxMinor: z.number() }).nullable(),
  ratings: z.array(z.object({ minRating: z.number(), count: z.number().int().nonnegative() })),
  inStockCount: z.number().int().nonnegative(),
});
export type Facets = z.infer<typeof facets>;

export const totals = z.object({
  itemCount: z.number().int(),
  subtotalMinor: z.number().int(),
  shippingMinor: z.number().int(),
  totalMinor: z.number().int(),
  freeShippingRemainingMinor: z.number().int(),
});
export const cart = z.object({
  lines: z.array(
    z.object({
      variantId: z.string(),
      productId: z.string(),
      title: z.string(),
      sellerId: z.string(),
      sellerName: z.string(),
      size: z.string(),
      colour: z.string(),
      thumbnailUrl: z.string().nullable(),
      unitPrice: money,
      quantity: z.number().int(),
      stock: z.number().int(),
    }),
  ),
  totals,
  currency: z.string(),
});
export type Cart = z.infer<typeof cart>;

export const addressInput = z.object({
  fullName: z.string(),
  phone: z.string(),
  line1: z.string(),
  line2: z.string().optional(),
  city: z.string(),
  state: z.string(),
  pincode: z.string(),
});
export type AddressInput = z.infer<typeof addressInput>;
export const address = addressInput.extend({ id: z.string(), isDefault: z.boolean() });
export type Address = z.infer<typeof address>;

const orderStatus = z.enum(['placed', 'shipped', 'delivered', 'cancelled']);
export const order = z.object({
  id: z.string(),
  status: orderStatus,
  paymentMethod: z.string(),
  placedAt: z.string(),
  items: z.array(
    z.object({
      variantId: z.string(),
      productId: z.string(),
      title: z.string(),
      sellerName: z.string(),
      size: z.string(),
      colour: z.string(),
      unitPrice: money,
      quantity: z.number().int(),
      lineTotal: money,
    }),
  ),
  subtotal: money,
  shipping: money,
  total: money,
  shipTo: addressInput,
});
export type Order = z.infer<typeof order>;
export const orderSummary = z.object({
  id: z.string(),
  status: orderStatus,
  placedAt: z.string(),
  total: money,
  itemCount: z.number().int(),
  firstItemTitle: z.string(),
});

export const productStatus = z.enum(['draft', 'active', 'archived']);
export type ProductStatus = z.infer<typeof productStatus>;
export const sellerDashboard = z.object({
  storeName: z.string(),
  products: z.object({ active: z.number(), draft: z.number(), archived: z.number() }),
  unitsInStock: z.number(),
  openOrders: z.number(),
  revenue: money,
});
export const sellerProductSummary = z.object({
  id: z.string(),
  title: z.string(),
  status: productStatus,
  price: money,
  thumbnailUrl: z.string().nullable(),
  variantCount: z.number(),
  unitsInStock: z.number(),
});
export const sellerProduct = z.object({
  id: z.string(),
  status: productStatus,
  title: z.string(),
  description: z.string(),
  categoryId: z.string(),
  price: money,
  variants: z.array(z.object({ id: z.string(), size: z.string(), colour: z.string(), stock: z.number() })),
  images: z.array(z.string()),
});
export type SellerProduct = z.infer<typeof sellerProduct>;
export const receivedOrder = z.object({
  id: z.string(),
  placedAt: z.string(),
  status: orderStatus,
  items: z.array(
    z.object({
      variantId: z.string(),
      title: z.string(),
      size: z.string(),
      colour: z.string(),
      quantity: z.number(),
      lineTotal: money,
      fulfilment: z.enum(['pending', 'shipped', 'cancelled']),
    }),
  ),
  total: money,
  shipTo: addressInput,
});
export type ReceivedOrder = z.infer<typeof receivedOrder>;

const namedRef = z.object({ id: z.string(), name: z.string() });
export const searchSuggestions = z.object({
  products: z.array(z.object({ id: z.string(), title: z.string(), thumbnailUrl: z.string().nullable() })),
  categories: z.array(namedRef),
  brands: z.array(namedRef),
  didYouMean: z.string().optional(),
});
export type SearchSuggestions = z.infer<typeof searchSuggestions>;
