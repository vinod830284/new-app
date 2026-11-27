import { REDACTED, redact, redactString } from './redact';

describe('redact', () => {
  it('removes sensitive keys at any depth', () => {
    expect(
      redact({
        username: 'emily',
        password: 'hunter2',
        nested: {
          accessToken: 'abc',
          refresh_token: 'def',
          headers: { Authorization: 'Bearer x' },
        },
      }),
    ).toEqual({
      username: 'emily',
      password: REDACTED,
      nested: {
        accessToken: REDACTED,
        refresh_token: REDACTED,
        headers: { Authorization: REDACTED },
      },
    });
  });

  it('scrubs bearer tokens and JWTs embedded in strings', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl';
    expect(redactString(`header Bearer abc.def and ${jwt}`)).toBe(
      `header Bearer ${REDACTED} and ${REDACTED}`,
    );
  });

  it('serialises errors without their stack', () => {
    expect(redact(new Error('boom'))).toEqual({ name: 'Error', message: 'boom' });
  });

  it('truncates very deep structures', () => {
    const deep = { a: { b: { c: { d: { e: { f: { g: { h: 1 } } } } } } } };
    expect(JSON.stringify(redact(deep))).toContain('[Truncated]');
  });
});
