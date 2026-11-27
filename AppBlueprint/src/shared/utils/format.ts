const currencyFormatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** Formatter is created once — constructing Intl formatters per render is expensive. */
export function formatPrice(amount: number): string {
  return currencyFormatter.format(amount);
}
