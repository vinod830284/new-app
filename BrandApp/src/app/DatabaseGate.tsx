import { useQuery } from '@tanstack/react-query';
import React, { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { ErrorState } from '@/shared/ui/ErrorState';
import { LoadingState } from '@/shared/ui/LoadingState';

import { prepareLocalData } from './localData';

export const localDataQueryKey = ['local-data', 'ready'] as const;

/** Blocks the UI until the encrypted database is open, migrated and seeded. */
export function DatabaseGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { isPending, isError, refetch } = useQuery({
    queryKey: localDataQueryKey,
    queryFn: prepareLocalData,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false, // failures are not transient network errors; the user retries explicitly
    refetchOnWindowFocus: false,
  });

  if (isPending) {
    return <LoadingState label={t('startup.preparingStorage')} />;
  }
  if (isError) {
    return (
      <ErrorState
        title={t('startup.storageUnavailableTitle')}
        message={t('startup.storageUnavailableMessage')}
        retryLabel={t('common.tryAgain')}
        onRetry={() => {
          refetch().catch(() => undefined);
        }}
      />
    );
  }
  return <>{children}</>;
}
