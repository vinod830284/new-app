import { create } from 'zustand';

import type { ShopIntent } from './shopFilters';

/**
 * Hand-over from the search screen to the shop list (they are separate screens). The shop consumes the
 * intent once. Runtime only: never persisted, holds no secrets.
 */
interface ShopIntentState {
  intent: ShopIntent | null;
  request: (intent: ShopIntent) => void;
  consume: () => void;
}

export const useShopIntentStore = create<ShopIntentState>(set => ({
  intent: null,
  request: intent => set({ intent }),
  consume: () => set({ intent: null }),
}));

/** For route adapters: ask the shop list to show a search / category / brand. */
export function requestShop(intent: ShopIntent): void {
  useShopIntentStore.getState().request(intent);
}
