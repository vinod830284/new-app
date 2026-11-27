import { withAlpha } from './color';

describe('withAlpha', () => {
  it('appends the alpha channel to #RRGGBB', () => {
    expect(withAlpha('#FFFFFF', 0.5)).toBe('#FFFFFF80');
    expect(withAlpha('#0a0a0a', 1)).toBe('#0a0a0aFF');
    expect(withAlpha('#000000', 0)).toBe('#00000000');
  });

  it('clamps out-of-range alpha', () => {
    expect(withAlpha('#123456', 2)).toBe('#123456FF');
    expect(withAlpha('#123456', -1)).toBe('#12345600');
  });

  it('leaves other colour formats alone', () => {
    expect(withAlpha('rgba(0,0,0,0.5)', 0.2)).toBe('rgba(0,0,0,0.5)');
    expect(withAlpha('#FFF', 0.2)).toBe('#FFF');
  });
});
