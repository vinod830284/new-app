import { create } from 'zustand';

import type { Threat } from './threatPolicy';

/** Threats detected during this app session. Never persisted: re-evaluated on every launch. */
interface SecurityState {
  detected: Threat[];
  /**
   * The integrity SDK finished its startup checks (any threat found by then has been reported).
   * Money-moving actions (checkout) wait for this: a compromised device must not slip an order in
   * before detection completes (security review R5).
   */
  checksFinished: boolean;
  /** Monitoring could not start (reported as an error). Checkout then doesn't wait (fail open). */
  monitoringUnavailable: boolean;
  recordThreat: (threat: Threat) => boolean;
  markChecksFinished: () => void;
  markMonitoringUnavailable: () => void;
  reset: () => void;
}

export const useSecurityStore = create<SecurityState>()((set, get) => ({
  detected: [],
  checksFinished: false,
  monitoringUnavailable: false,
  markChecksFinished: () => set({ checksFinished: true }),
  markMonitoringUnavailable: () => set({ monitoringUnavailable: true }),
  /** Returns true the first time a threat is seen in this session (used to report once). */
  recordThreat: threat => {
    if (get().detected.includes(threat)) {
      return false;
    }
    set(state => ({ detected: [...state.detected, threat] }));
    return true;
  },
  reset: () => set({ detected: [], checksFinished: false, monitoringUnavailable: false }),
}));

/** true once checkout may proceed (startup integrity checks done, or monitoring unavailable). */
export const useIntegrityChecksSettled = () =>
  useSecurityStore(state => state.checksFinished || state.monitoringUnavailable);
