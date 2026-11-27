/**
 * Semantic version comparison for MAJOR.MINOR.PATCH strings (pre-release and
 * build metadata are ignored, e.g. "1.4.0-beta.1+77" → 1.4.0).
 */
export type Version = readonly [major: number, minor: number, patch: number];

export function parseVersion(input: string): Version | null {
  const match = /^\s*v?(\d+)\.(\d+)(?:\.(\d+))?/.exec(input);
  if (!match) {
    return null;
  }
  return [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)];
}

/** Returns -1 if a < b, 0 if equal, 1 if a > b. Throws on unparseable input. */
export function compareVersions(a: string, b: string): -1 | 0 | 1 {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (!left || !right) {
    throw new Error(`Cannot compare versions "${a}" and "${b}"`);
  }
  for (let i = 0; i < 3; i++) {
    const l = left[i] ?? 0;
    const r = right[i] ?? 0;
    if (l !== r) {
      return l < r ? -1 : 1;
    }
  }
  return 0;
}
