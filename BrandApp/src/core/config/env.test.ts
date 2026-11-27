import { parseEnv } from './env';

const valid = {
  APP_ENV: 'development',
  API_BASE_URL: 'https://api.example.com',
  CONFIG_API_URL: 'https://config.example.com',
  DEEP_LINK_HOST: 'app.example.com',
};

describe('parseEnv', () => {
  it('applies defaults and coerces types', () => {
    const env = parseEnv({ ...valid, HTTP_TIMEOUT_MS: '2000', SENTRY_DSN: '  ' });
    expect(env.HTTP_TIMEOUT_MS).toBe(2000);
    expect(env.LOG_LEVEL).toBe('info');
    expect(env.SENTRY_DSN).toBeUndefined();
  });

  it('fails fast with a readable message on invalid configuration', () => {
    expect(() => parseEnv({ ...valid, APP_ENV: 'prod', API_BASE_URL: 'not a url' })).toThrow(
      /Invalid environment configuration/,
    );
  });

  it('refuses staging/production builds without freeRASP identifiers (would block every user)', () => {
    expect(() => parseEnv({ ...valid, APP_ENV: 'production' })).toThrow(/RASP_IOS_TEAM_ID/);
    expect(
      parseEnv({
        ...valid,
        APP_ENV: 'production',
        RASP_WATCHER_EMAIL: 'security@example.com',
        RASP_ANDROID_CERT_HASHES: 'abc=',
        RASP_IOS_TEAM_ID: 'ABCDE12345',
      }).APP_ENV,
    ).toBe('production');
  });
});
