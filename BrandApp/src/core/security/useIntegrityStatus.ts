import { useMemo } from 'react';

import { useRemoteConfig } from '@/core/remoteConfig/useRemoteConfig';

import { useSecurityStore } from './securityStore';
import { evaluateIntegrity, type IntegrityStatus } from './threatPolicy';

export function useIntegrityStatus(): IntegrityStatus {
  const detected = useSecurityStore(state => state.detected);
  const { data } = useRemoteConfig();
  // Protection can only be RELAXED by a config fetched from the network in this session. A cached
  // config is a plain file an attacker on a rooted device can edit; defaults never relax it.
  // (Remaining gap: the fetch is not signed/pinned yet — see docs/security/MASVS.md.)
  const blockingEnabled =
    data?.source === 'network' ? data.config.security.blockCompromisedDevices : true;
  return useMemo(
    () => evaluateIntegrity(detected, { isDevBuild: __DEV__, blockingEnabled }),
    [detected, blockingEnabled],
  );
}
