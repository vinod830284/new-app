/** Labels for filter chips with counts, e.g. "M (12)". */
export const facetLabel = (value: string, count: number) => `${value} (${count})`;
export const ratingLabel = (minRating: number, count: number) => `${minRating}★ & above (${count})`;
export const inStockLabel = (count: number) => `In stock only (${count})`;
export const facetAria = (value: string, count: number) => `${value}, ${count} ${count === 1 ? 'product' : 'products'}`;
export const ratingAria = (minRating: number, count: number) => `${minRating} stars and above, ${count} ${count === 1 ? 'product' : 'products'}`;
