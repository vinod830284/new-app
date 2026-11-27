import { didYouMean, editDistance, tokenize } from './typo';

const vocabulary = ['kurta', 'kurtas', 'jeans', 'saree', 'indigo', 'threads', 'handloom'];

describe('typo tolerance', () => {
  it.each([
    ['kurta', 'kurta', 0],
    ['kurat', 'kurta', 1], // swapped neighbours cost 1
    ['jens', 'jeans', 1],
    ['sarre', 'saree', 1],
    ['abc', 'xyz', 3],
  ])('edit distance %s → %s is %i', (a, b, distance) => {
    expect(editDistance(a, b)).toBe(distance);
  });

  it('splits text into lower-case words', () => {
    expect(tokenize('Loom & Weave, Kurta-Set 2')).toEqual(['loom', 'weave', 'kurta', 'set', '2']);
  });

  it.each([
    ['kurat', 'kurta'],
    ['Jenas', 'jeans'],
    ['indigo kurat', 'indigo kurta'],
    ['handlom', 'handloom'],
  ])('suggests the closest known words for "%s"', (query, expected) => {
    expect(didYouMean(query, vocabulary)).toBe(expected);
  });

  it('stays quiet for known words, prefixes, very short words and hopeless input', () => {
    expect(didYouMean('kurta', vocabulary)).toBeUndefined();
    expect(didYouMean('kur', vocabulary)).toBeUndefined(); // a prefix of a known word
    expect(didYouMean('xq', vocabulary)).toBeUndefined();
    expect(didYouMean('qqqxzx', vocabulary)).toBeUndefined();
    expect(didYouMean('kurat zzzzzz', vocabulary)).toBeUndefined(); // one word cannot be repaired
    expect(didYouMean('   ', vocabulary)).toBeUndefined();
  });
});
