import { scrypt as jsScrypt } from '@noble/hashes/scrypt.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';

import { scryptDerive } from './scrypt';

describe('scryptDerive', () => {
  it('matches the RFC 7914 test vector', async () => {
    // RFC 7914 §12: P="password", S="NaCl", N=1024, r=8, p=16, dkLen=64
    const key = await scryptDerive(utf8ToBytes('password'), utf8ToBytes('NaCl'), {
      N: 1024,
      r: 8,
      p: 16,
      dkLen: 64,
    });
    expect(bytesToHex(key)).toBe(
      'fdbabe1c9d3472007856e7190d01e9fe7c6ad7cbc8237830e77376634b3731622eaf30d92e22a3886ff109279d9830dac727afb94a83ee6d8360cbdfa2cc0640',
    );
  });

  it('produces the same bytes as the pure-JS implementation used for existing hashes', async () => {
    const params = { N: 2 ** 15, r: 8, p: 1, dkLen: 32 };
    const password = utf8ToBytes('DemoBuyer#2026');
    const salt = hexToBytes('00112233445566778899aabbccddeeff');
    const native = await scryptDerive(password, salt, params);
    expect(bytesToHex(native)).toBe(bytesToHex(jsScrypt(password, salt, params)));
  });
});
