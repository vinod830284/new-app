import { scrypt } from 'react-native-quick-crypto';

/**
 * scrypt key derivation in NATIVE code (OpenSSL via react-native-quick-crypto, off the JS thread).
 * Pure-JS scrypt took over a minute on Hermes (no JIT) for our parameters, which is why this exists.
 * Output is standard RFC 7914 scrypt: identical bytes to any other correct implementation, so
 * stored hashes don't depend on which library produced them.
 */
export interface ScryptParams {
  N: number;
  r: number;
  p: number;
  dkLen: number;
}

export function scryptDerive(
  password: Uint8Array,
  salt: Uint8Array,
  { N, r, p, dkLen }: ScryptParams,
): Promise<Uint8Array> {
  // Working memory is 128·N·r bytes; allow exactly that plus headroom, never more.
  const maxmem = 128 * N * r * 2;
  return new Promise((resolve, reject) => {
    scrypt(password, salt, dkLen, { N, r, p, maxmem }, (error, key) => {
      if (error || !key) {
        reject(error ?? new Error('scrypt returned no key'));
        return;
      }
      resolve(new Uint8Array(key.buffer, key.byteOffset, key.byteLength));
    });
  });
}
