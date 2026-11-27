import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { api } from './api';

/**
 * The buyer home layout comes from the SAME app-config the mobile app uses (`home` section, served by
 * the API at /v1/app-config): category image template, banners, curated rows. Marketing changes it once,
 * both clients follow. Copy is keyed like the app's translations (en below).
 */
const query = z.object({
  categoryId: z.string().optional(),
  minPriceMinor: z.number().int().optional(),
  maxPriceMinor: z.number().int().optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc']).optional(),
});
export type HomeQuery = z.infer<typeof query>;

const homeSchema = z.object({
  categoryImage: z.string(),
  banners: z.array(z.object({ id: z.string(), eyebrowKey: z.string(), titleKey: z.string(), subtitleKey: z.string(), image: z.string(), query })),
  rows: z.array(z.object({ id: z.string(), titleKey: z.string(), query, limit: z.number().int() })),
});
export type HomeConfig = z.infer<typeof homeSchema>;

export const useHomeConfig = () =>
  useQuery({
    queryKey: ['app-config', 'home'],
    staleTime: 5 * 60_000,
    queryFn: async () => (await api('/v1/app-config', { auth: false, schema: z.object({ home: homeSchema }) })).home,
  });

/** English copy for the config keys (same text as BrandApp/src/core/i18n/locales/en.json → home). */
const EN: Record<string, string> = {
  'home.banners.festive.eyebrow': 'Festive edit',
  'home.banners.festive.title': 'Celebrate in handloom',
  'home.banners.festive.subtitle': 'Kurtas and ethnic sets from independent labels',
  'home.banners.denim.eyebrow': 'Everyday denim',
  'home.banners.denim.title': 'Jeans that fit',
  'home.banners.denim.subtitle': 'Waist sizes 28 to 40',
  'home.banners.under999.eyebrow': 'Smart buys',
  'home.banners.under999.title': 'Under ₹999',
  'home.banners.under999.subtitle': 'Tees, shirts and more',
  'home.rows.under999': 'Under ₹999',
  'home.rows.newIn': 'New in',
  'home.rows.topRated': 'Top rated',
  'home.rows.ethnic': 'Ethnic wear',
};
export const text = (key: string) => EN[key] ?? key;

export function discountPercent(priceMinor: number, mrpMinor: number): number {
  if (mrpMinor <= priceMinor || mrpMinor === 0) return 0;
  return Math.round(((mrpMinor - priceMinor) / mrpMinor) * 100);
}
export function compactCount(count: number): string {
  if (count < 1000) return String(count);
  const k = Math.round(count / 100) / 10;
  return `${Number.isInteger(k) ? k.toFixed(0) : k.toFixed(1)}k`;
}
