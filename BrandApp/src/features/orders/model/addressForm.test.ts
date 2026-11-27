import { normaliseAddress, validateAddress } from './addressForm';

const valid = {
  fullName: 'Asha',
  phone: '+919876543210',
  line1: '12 MG Road',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '560 001',
};

describe('address validation (India)', () => {
  it('accepts a valid address and normalises spacing', () => {
    expect(validateAddress(valid)).toEqual({});
    expect(normaliseAddress({ ...valid, line2: '   ' })).not.toHaveProperty('line2');
    expect(normaliseAddress(valid).pincode).toBe('560001');
  });

  it('reports each invalid field with a translation key', () => {
    expect(
      validateAddress({
        ...valid,
        fullName: ' ',
        phone: '+911234567890',
        pincode: '012345',
        city: 'x'.repeat(61),
      }),
    ).toEqual({
      fullName: 'address.errors.required',
      phone: 'address.errors.phone',
      pincode: 'address.errors.pincode',
      city: 'address.errors.tooLong',
    });
  });
});
