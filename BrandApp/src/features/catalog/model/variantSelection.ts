import { compareSizes } from './sizeOrder';
import type { ProductVariant } from './types';

/** Sizes offered in a colour, in display order, with whether any of them is in stock. */
export function sizeOptions(
  variants: readonly ProductVariant[],
  colour: string | undefined,
): { size: string; inStock: boolean }[] {
  const bySize = new Map<string, boolean>();
  for (const v of variants) {
    if (colour === undefined || v.colour === colour) {
      bySize.set(v.size, (bySize.get(v.size) ?? false) || v.stock > 0);
    }
  }
  return [...bySize.keys()].sort(compareSizes).map(size => ({ size, inStock: bySize.get(size)! }));
}

/** The variant for a colour + size, if both are chosen and the combination exists. */
export function selectVariant(
  variants: readonly ProductVariant[],
  colour: string | undefined,
  size: string | undefined,
): ProductVariant | undefined {
  if (colour === undefined || size === undefined) return undefined;
  return variants.find(v => v.colour === colour && v.size === size);
}
