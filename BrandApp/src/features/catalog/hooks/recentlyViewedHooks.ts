import { useEffect } from 'react';

import { runSafely } from '@/core/errors/globalErrorHandlers';
import { can, getSessionUser, useCurrentUser } from '@/features/auth';

import { recentlyViewedRepository } from '../data';
import { mergeRecentlyViewed, useRecentlyViewedStore } from '../model/recentlyViewed';
import { planRecentlyViewedSync } from '../model/recentlyViewedSync';

/** Recently viewed product ids on this device, newest first (max 20). */
export function useRecentlyViewedIds(): string[] {
  return useRecentlyViewedStore(state => state.ids);
}

/** Records a product the shopper opened: on the device always, and on the server when signed in. */
export function useRecordRecentlyViewed(productId: string | undefined): void {
  const userId = useCurrentUser()?.id;
  useEffect(() => {
    if (!productId) return;
    useRecentlyViewedStore.getState().record(productId);
    if (can(getSessionUser(), 'wishlist:use')) {
      runSafely(recentlyViewedRepository.record([productId]), 'recently-viewed-record');
    }
  }, [productId, userId]);
}

/**
 * On sign-in / app start: upload the device's views (including those made while signed out), then
 * merge the server list into the device list. Failures are logged and retried on the next start.
 */
export function useRecentlyViewedSync(): void {
  const user = useCurrentUser();
  const userId = can(user, 'wishlist:use') ? user?.id : undefined;
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const sync = async () => {
      const store = useRecentlyViewedStore.getState();
      const plan = planRecentlyViewedSync(store.owner, userId, store.ids);
      // Another account's list is dropped before anything else, so it can never reach this account.
      if (store.owner !== null && store.owner !== userId) store.replace([], userId);
      if (plan.upload.length) await recentlyViewedRepository.record(plan.upload);
      const server = await recentlyViewedRepository.list();
      if (cancelled) return;
      // Views opened while the requests ran are newer than `plan.base`: keep them in front.
      const current = useRecentlyViewedStore.getState().ids;
      const fresh = current.filter(id => !plan.base.includes(id));
      useRecentlyViewedStore
        .getState()
        .replace(mergeRecentlyViewed([...fresh, ...plan.base], server), userId);
    };
    runSafely(sync(), 'recently-viewed-sync');
    return () => {
      cancelled = true;
    };
  }, [userId]);
}
