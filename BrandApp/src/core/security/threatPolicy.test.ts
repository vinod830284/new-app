import { DEVELOPMENT_THREATS, THREATS, THREAT_POLICY, evaluateIntegrity } from './threatPolicy';

const prod = { isDevBuild: false, blockingEnabled: true };
const dev = { isDevBuild: true, blockingEnabled: true };

describe('threat policy', () => {
  it('has an explicit response for every threat freeRASP can report', () => {
    for (const threat of THREATS) {
      expect(['block', 'report']).toContain(THREAT_POLICY[threat]);
    }
  });

  it.each(['privilegedAccess', 'hooks', 'appIntegrity', 'debug', 'automation'] as const)(
    'blocks production builds on %s',
    threat => {
      expect(evaluateIntegrity([threat], prod)).toEqual({
        status: 'compromised',
        blockingThreats: [threat],
      });
    },
  );

  it('only reports lower-risk signals', () => {
    expect(
      evaluateIntegrity(['unofficialStore', 'systemVPN', 'screenshot', 'passcode'], prod),
    ).toEqual({
      status: 'secure',
    });
  });

  it('ignores developer-environment threats in dev builds but never root/hooks', () => {
    expect(evaluateIntegrity([...DEVELOPMENT_THREATS], dev)).toEqual({ status: 'secure' });
    expect(evaluateIntegrity(['privilegedAccess', 'debug'], dev)).toEqual({
      status: 'compromised',
      blockingThreats: ['privilegedAccess'],
    });
  });

  it('can be switched off remotely (false-positive kill switch)', () => {
    expect(
      evaluateIntegrity(['privilegedAccess'], { isDevBuild: false, blockingEnabled: false }),
    ).toEqual({
      status: 'secure',
    });
  });
});
