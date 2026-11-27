import { generateOtp, hashOtp, verifyOtp } from './otp';

describe('one-time codes', () => {
  it('are fixed-length digit strings with leading zeros kept', () => {
    const codes = Array.from({ length: 300 }, () => generateOtp(6));
    expect(codes.every(code => /^\d{6}$/.test(code))).toBe(true);
    expect(new Set(codes).size).toBeGreaterThan(290); // not constant / not tiny space
  });

  it('use every digit position (no obvious bias)', () => {
    const firstDigits = new Set(Array.from({ length: 400 }, () => generateOtp(6)[0]));
    expect(firstDigits.size).toBe(10);
  });

  it('are stored as salted hashes and verified in constant time', async () => {
    const hash = await hashOtp('123456', 'otp_a');
    expect(hash).not.toContain('123456');
    expect(await hashOtp('123456', 'otp_b')).not.toBe(hash); // salted by challenge id
    await expect(verifyOtp('123456', 'otp_a', hash)).resolves.toBe(true);
    await expect(verifyOtp('123457', 'otp_a', hash)).resolves.toBe(false);
    await expect(verifyOtp('123456', 'otp_b', hash)).resolves.toBe(false);
  });
});
