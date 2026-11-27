import { evaluateUpdate } from './evaluateUpdate';

const rule = {
  minimumVersion: '2.0.0',
  latestVersion: '2.3.0',
  storeUrl: 'https://apps.apple.com/app/id0000000000/app',
};

describe('evaluateUpdate', () => {
  it('forces an update below the minimum supported version', () => {
    expect(evaluateUpdate('1.9.9', rule)).toEqual({
      status: 'force',
      storeUrl: rule.storeUrl,
      minimumVersion: '2.0.0',
    });
  });

  it('suggests a soft update between minimum and latest', () => {
    expect(evaluateUpdate('2.1.0', rule)).toEqual({
      status: 'soft',
      storeUrl: rule.storeUrl,
      latestVersion: '2.3.0',
    });
  });

  it('does nothing on the latest version or newer', () => {
    expect(evaluateUpdate('2.3.0', rule)).toEqual({ status: 'none' });
    expect(evaluateUpdate('3.0.0', rule)).toEqual({ status: 'none' });
  });

  it('treats exactly the minimum version as supported', () => {
    expect(evaluateUpdate('2.0.0', rule).status).toBe('soft');
  });

  it('fails open when the installed version cannot be parsed', () => {
    expect(evaluateUpdate('unknown', rule)).toEqual({ status: 'none' });
  });
});
