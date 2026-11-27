/**
 * Phone numbers are stored and sent as E.164 (+<country><national>). Input is the national number
 * typed by the user plus a country from the app config.
 */
export interface PhoneCountry {
  iso: string;
  dialCode: string;
  nationalNumberLength: number;
  name: string;
}

const E164 = /^\+[1-9]\d{6,14}$/;

export function isE164(phone: string): boolean {
  return E164.test(phone);
}

/**
 * Server-side canonical form: the ONLY string an account's number can have. E.164 alone allows
 * `+9109000000001` next to `+919000000001` (same subscriber, different strings → a second account).
 * India: exactly 10 national digits starting 6–9. Other countries: plain E.164 for now (the backend
 * uses libphonenumber).
 */
export function canonicalPhone(phone: string): string | null {
  if (!isE164(phone)) return null;
  if (phone.startsWith('+91')) return /^\+91[6-9]\d{9}$/.test(phone) ? phone : null;
  return phone;
}

/** Digits only (users paste "98765 43210", "098765-43210"…); a leading national 0 is dropped. */
export function nationalDigits(input: string): string {
  return input.replace(/\D/g, '').replace(/^0+/, '');
}

/** E.164 or null when the number doesn't have the country's length. */
export function toE164(country: PhoneCountry, input: string): string | null {
  const digits = nationalDigits(input);
  if (digits.length !== country.nationalNumberLength) return null;
  const phone = `${country.dialCode}${digits}`;
  return isE164(phone) ? phone : null;
}

/** Used when no country is given (the launch market). */
const DEFAULT_COUNTRY: PhoneCountry = {
  iso: 'IN',
  dialCode: '+91',
  nationalNumberLength: 10,
  name: 'India',
};

/** "+91 98765 43210" style, for display only. */
export function formatPhone(phone: string, country: PhoneCountry = DEFAULT_COUNTRY): string {
  if (
    phone.startsWith(country.dialCode) &&
    phone.length === country.dialCode.length + country.nationalNumberLength
  ) {
    const national = phone.slice(country.dialCode.length);
    const half = Math.ceil(national.length / 2);
    return `${country.dialCode} ${national.slice(0, half)} ${national.slice(half)}`;
  }
  return phone;
}

/** "+91 ••••• •3210": shown on the code screen. */
export function maskPhone(phone: string): string {
  return phone.length <= 4 ? phone : `${phone.slice(0, -4).replace(/\d/g, '•')}${phone.slice(-4)}`;
}
