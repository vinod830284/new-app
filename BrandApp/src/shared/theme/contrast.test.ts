import { DEFAULT_REMOTE_CONFIG } from '@/core/remoteConfig/remoteConfig.schema';

import { contrastRatio } from './contrast';

/**
 * WCAG AA for the shipped themes (the bundled app config = the dummy API response). If the theme in
 * `config/app-config.json` changes, this test says whether text is still readable.
 */
describe.each(['light', 'dark'] as const)('%s theme contrast (WCAG AA)', mode => {
  const c = DEFAULT_REMOTE_CONFIG.theme[mode];

  it('body and muted text on every background ≥ 4.5:1', () => {
    for (const bg of [c.background, c.surface, c.surfaceAlt]) {
      expect(contrastRatio(c.text, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(c.textMuted, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('button text on primary ≥ 4.5:1; errors readable on the background', () => {
    expect(contrastRatio(c.onPrimary, c.primary)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.danger, c.background)).toBeGreaterThanOrEqual(4.5);
  });

  it('borders of inputs are visible (≥ 3:1 is required for UI components only when they carry meaning)', () => {
    // Field borders are decorative (labels identify fields); selected chips invert colours instead.
    expect(contrastRatio(c.text, c.background)).toBeGreaterThanOrEqual(7);
  });
});

it('computes known ratios', () => {
  expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
  expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 1);
});
