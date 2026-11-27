import type { AddressInput } from './types';

/**
 * Address validation (India). Returns translation KEYS per field, so screens translate and the same
 * function guards the repository (the server re-validates; the UI just answers faster).
 */
export type AddressField = keyof AddressInput;
export type AddressErrorKey =
  | 'address.errors.required'
  | 'address.errors.tooLong'
  | 'address.errors.phone'
  | 'address.errors.pincode';
export type AddressErrors = Partial<Record<AddressField, AddressErrorKey>>;

const MAX = { fullName: 60, line1: 120, line2: 120, city: 60, state: 60 } as const;
const PINCODE = /^[1-9]\d{5}$/;
const PHONE = /^\+91[6-9]\d{9}$/;

/** Trims and collapses whitespace; drops an empty line 2. */
export function normaliseAddress(input: AddressInput): AddressInput {
  const clean = (value: string) => value.trim().replace(/\s+/g, ' ');
  const line2 = input.line2 ? clean(input.line2) : '';
  return {
    fullName: clean(input.fullName),
    phone: input.phone.trim(),
    line1: clean(input.line1),
    ...(line2 ? { line2 } : {}),
    city: clean(input.city),
    state: clean(input.state),
    pincode: input.pincode.replace(/\s/g, ''),
  };
}

export function validateAddress(raw: AddressInput): AddressErrors {
  const input = normaliseAddress(raw);
  const errors: AddressErrors = {};
  for (const field of ['fullName', 'line1', 'city', 'state'] as const) {
    if (!input[field]) errors[field] = 'address.errors.required';
    else if (input[field].length > MAX[field]) errors[field] = 'address.errors.tooLong';
  }
  if (input.line2 && input.line2.length > MAX.line2) errors.line2 = 'address.errors.tooLong';
  if (!PHONE.test(input.phone)) errors.phone = 'address.errors.phone';
  if (!PINCODE.test(input.pincode)) errors.pincode = 'address.errors.pincode';
  return errors;
}
