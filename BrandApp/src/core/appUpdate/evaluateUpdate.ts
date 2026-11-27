import type { PlatformUpdateRule } from '@/core/remoteConfig/remoteConfig.schema';

import { compareVersions } from './version';

export type UpdateDecision =
  | { status: 'none' }
  | { status: 'soft'; storeUrl: string; latestVersion: string }
  | { status: 'force'; storeUrl: string; minimumVersion: string };

/**
 * Pure decision function (unit-tested exhaustively):
 *   installed < minimumVersion → force (blocking screen)
 *   installed < latestVersion  → soft  (dismissible banner)
 *   otherwise                  → none
 *
 * An unparseable installed or configured version never blocks the user (fail open).
 */
export function evaluateUpdate(installedVersion: string, rule: PlatformUpdateRule): UpdateDecision {
  try {
    if (compareVersions(installedVersion, rule.minimumVersion) < 0) {
      return { status: 'force', storeUrl: rule.storeUrl, minimumVersion: rule.minimumVersion };
    }
    if (compareVersions(installedVersion, rule.latestVersion) < 0) {
      return { status: 'soft', storeUrl: rule.storeUrl, latestVersion: rule.latestVersion };
    }
  } catch {
    return { status: 'none' };
  }
  return { status: 'none' };
}
