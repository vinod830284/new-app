import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { analytics } from '@/core/analytics/analytics';
import { can, useCurrentUser } from '@/features/auth';

import { wishlistRepository } from '../data';

export const wishlistKeys = {
  all: ['wishlist'] as const,
  ids: (userId: string | undefined) => [...wishlistKeys.all, userId, 'ids'] as const,
};

/** Saved product ids, newest first. Keyed by user, so accounts never share a cache entry. */
export function useWishlistIds() {
  const user = useCurrentUser();
  return useQuery({
    queryKey: wishlistKeys.ids(user?.id),
    queryFn: () => wishlistRepository.listProductIds(),
    enabled: can(user, 'wishlist:use'),
  });
}

export function useIsSaved(productId: string): boolean {
  const { data } = useWishlistIds();
  return data?.includes(productId) ?? false;
}

/** Save / unsave with an optimistic update; rolls back if the write fails. */
export function useToggleWishlist() {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const key = wishlistKeys.ids(user?.id);

  return useMutation({
    mutationKey: ['wishlist', 'toggle'],
    mutationFn: async ({ productId, save }: { productId: string; save: boolean }) => {
      if (save) {
        await wishlistRepository.add(productId);
      } else {
        await wishlistRepository.remove(productId);
      }
    },
    onMutate: async ({ productId, save }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<string[]>(key);
      queryClient.setQueryData<string[]>(key, (ids = []) =>
        save
          ? [productId, ...ids.filter(id => id !== productId)]
          : ids.filter(id => id !== productId),
      );
      return { previous };
    },
    onError: (_error, _input, context) => {
      queryClient.setQueryData(key, context?.previous);
    },
    onSuccess: (_data, { save }) => {
      analytics.track(save ? 'wishlist_item_added' : 'wishlist_item_removed', {});
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}
