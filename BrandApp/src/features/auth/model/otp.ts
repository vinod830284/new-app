import { bytesToHex, randomBytes, utf8ToBytes } from '@noble/hashes/utils.js';

import { scryptDerive } from '@/core/crypto/scrypt';

import { constantTimeEqual } from './tokens';

/**
 * One-time codes. Generated from the platform CSPRNG with rejection sampling (no modulo bias);
 * stored only as scrypt(code, salt = challenge id) so a copied database doesn't reveal live codes
 * cheaply. Verification compares in constant time.
 */
export const OTP_LENGTH = 6;
const OTP_KDF = { N: 2 ** 14, r: 8, p: 1, dkLen: 32 };

export function generateOtp(length = OTP_LENGTH): string {
  const limit = 10 ** length;
  // Largest multiple of `limit` below 2^32: values above it would bias the low codes.
  const ceiling = Math.floor(0x1_0000_0000 / limit) * limit;
  for (;;) {
    const bytes = randomBytes(4);
    const value = bytes[0]! * 0x100_0000 + bytes[1]! * 0x1_0000 + bytes[2]! * 0x100 + bytes[3]!;
    if (value < ceiling) return String(value % limit).padStart(length, '0');
  }
}

export async function hashOtp(code: string, challengeId: string): Promise<string> {
  return bytesToHex(await scryptDerive(utf8ToBytes(code), utf8ToBytes(challengeId), OTP_KDF));
}

export async function verifyOtp(
  code: string,
  challengeId: string,
  stored: string,
): Promise<boolean> {
  const actual = utf8ToBytes(await hashOtp(code, challengeId));
  return constantTimeEqual(actual, utf8ToBytes(stored));
}
