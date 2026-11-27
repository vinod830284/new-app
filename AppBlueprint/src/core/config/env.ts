import Config from 'react-native-config';
import { z } from 'zod';

/**
 * Typed, validated environment configuration.
 *
 * react-native-config injects the values of `.env.<environment>` at native build
 * time. Everything here is PUBLIC (it ships inside the binary) — never secrets.
 * Validation fails fast so a mis-configured build is caught on first launch in
 * development/QA instead of silently talking to the wrong backend.
 */
const optionalString = z
  .string()
  .optional()
  .transform(value => (value?.trim() ? value.trim() : undefined));

export const envSchema = z.object({
  APP_ENV: z.enum(['development', 'qa', 'staging', 'production']),
  API_BASE_URL: z.url(),
  CONFIG_API_URL: z.url(),
  DEEP_LINK_HOST: z.string().min(1),
  HTTP_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  SENTRY_DSN: optionalString,
  POSTHOG_API_KEY: optionalString,
  POSTHOG_HOST: z.url().default('https://us.i.posthog.com'),
});

export type Env = z.infer<typeof envSchema>;
export type AppEnvironment = Env['APP_ENV'];

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment configuration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

export const env: Env = parseEnv(Config);

export const isProduction = env.APP_ENV === 'production';
