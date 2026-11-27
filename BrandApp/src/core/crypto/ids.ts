import { bytesToHex, randomBytes } from '@noble/hashes/utils.js';

/** Opaque, unguessable ids (`usr_…`, `ord_…`): 64 random bits from the platform CSPRNG. */
export function newId(prefix: string): string {
  return `${prefix}_${bytesToHex(randomBytes(8))}`;
}
