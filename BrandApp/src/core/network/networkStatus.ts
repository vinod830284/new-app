import NetInfo from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

/**
 * Bridges device connectivity into TanStack Query so queries pause while offline
 * and refetch automatically on reconnect. Returns the unsubscribe function.
 */
export function startNetworkMonitoring(): () => void {
  onlineManager.setEventListener(setOnline =>
    NetInfo.addEventListener(state => {
      // isInternetReachable is null while unknown — treat unknown as online.
      setOnline(state.isConnected !== false && state.isInternetReachable !== false);
    }),
  );
  return () => onlineManager.setEventListener(() => undefined);
}

export function useIsOnline(): boolean {
  return useSyncExternalStore(
    callback => onlineManager.subscribe(callback),
    () => onlineManager.isOnline(),
  );
}
