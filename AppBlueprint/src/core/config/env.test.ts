import { parseEnv } from './env';

const valid = {
  APP_ENV: 'staging',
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
});
