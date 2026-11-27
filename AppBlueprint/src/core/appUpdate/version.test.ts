import { compareVersions, parseVersion } from './version';

describe('parseVersion', () => {
  it.each([
    ['1.2.3', [1, 2, 3]],
    ['v2.0.1', [2, 0, 1]],
    ['1.4', [1, 4, 0]],
    ['1.4.0-beta.1+77', [1, 4, 0]],
  ])('parses %s', (input, expected) => {
    expect(parseVersion(input)).toEqual(expected);
  });

  it.each(['', 'abc', '1', 'one.two.three'])('rejects %p', input => {
    expect(parseVersion(input)).toBeNull();
  });
});

describe('compareVersions', () => {
  it.each([
    ['1.0.0', '1.0.0', 0],
    ['1.0.0', '1.0.1', -1],
    ['1.10.0', '1.9.9', 1], // numeric, not lexicographic
    ['2.0.0', '10.0.0', -1],
    ['1.2', '1.2.0', 0],
  ] as const)('%s vs %s → %d', (a, b, expected) => {
    expect(compareVersions(a, b)).toBe(expected);
  });

  it('throws on invalid input so callers must decide how to fail', () => {
    expect(() => compareVersions('x', '1.0.0')).toThrow();
  });
});
