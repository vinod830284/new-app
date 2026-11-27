import React, { type ReactNode } from 'react';

import { DeviceNotSecureScreen } from '@/core/security/DeviceNotSecureScreen';
import { useIntegrityStatus } from '@/core/security/useIntegrityStatus';

/** Outermost gate: a compromised device never reaches data, accounts or payments. */
export function SecurityGate({ children }: { children: ReactNode }) {
  const integrity = useIntegrityStatus();
  if (integrity.status === 'compromised') {
    return <DeviceNotSecureScreen />;
  }
  return <>{children}</>;
}
