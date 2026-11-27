/**
 * What to do with the device list when a user signs in / the app starts signed in.
 * Views made signed out (or by this same user) are uploaded; a list that belongs to a DIFFERENT account
 * on this device is dropped, never uploaded to someone else's account.
 */
export function planRecentlyViewedSync(
  owner: string | null,
  userId: string,
  local: readonly string[],
): { upload: string[]; base: string[] } {
  if (owner !== null && owner !== userId) return { upload: [], base: [] };
  return { upload: [...local], base: [...local] };
}
