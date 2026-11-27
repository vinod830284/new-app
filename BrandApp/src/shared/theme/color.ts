/**
 * `#RRGGBB` + alpha (0..1) → `#RRGGBBAA`. Theme colours are validated as opaque `#RRGGBB`; anything
 * else (named colours, rgba) is returned unchanged rather than guessed at.
 */
export function withAlpha(color: string, alpha: number): string {
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) return color;
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 255);
  return `${color}${a.toString(16).padStart(2, '0').toUpperCase()}`;
}
