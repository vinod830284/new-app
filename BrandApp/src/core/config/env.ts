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

export const envSchema = z
  .object({
    APP_ENV: z.enum(['development', 'qa', 'staging', 'production']),
    API_BASE_URL: z.url(),
    /**
     * Where business data comes from: `local` = the encrypted SQLite "server" with dummy data,
     * `api` = the NestJS backend at API_BASE_URL. Swapped per feature in `features/<x>/data/index.ts`.
     */
    DATA_SOURCE: z.enum(['local', 'api']).default('local'),
    CONFIG_API_URL: z.url(),
    HTTP_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
    SENTRY_DSN: optionalString,
    POSTHOG_API_KEY: optionalString,
    POSTHOG_HOST: z.url().default('https://us.i.posthog.com'),
    /** freeRASP: where Talsec sends weekly security reports. */
    RASP_WATCHER_EMAIL: optionalString,
    /** freeRASP: Base64 SHA-256 of the Android signing certificate(s), comma-separated. */
    RASP_ANDROID_CERT_HASHES: optionalString,
    /** freeRASP: Apple Developer Team ID (tamper detection on iOS). */
    RASP_IOS_TEAM_ID: optionalString,
  })
  .superRefine((value, ctx) => {
    // A release build without these would make freeRASP flag the app as tampered and block EVERY user.
    // Failing at launch is caught in QA; a silent lock-out would reach customers.
    if (value.APP_ENV !== 'staging' && value.APP_ENV !== 'production') {
      return;
    }
    for (const key of [
      'RASP_WATCHER_EMAIL',
      'RASP_ANDROID_CERT_HASHES',
      'RASP_IOS_TEAM_ID',
    ] as const) {
      if (!value[key]) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: `${key} is required in ${value.APP_ENV}`,
        });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;
export type AppEnvironment = Env['APP_ENV'];

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(
      `Invalid environment configuration:\n${z.prettifyError(result.error)}\n` +
        `If APP_ENV looks wrong for this build, see docs/TROUBLESHOOTING.md ("Wrong environment").`,
    );
  }
  return result.data;
}

export const env: Env = parseEnv(Config);

export const isProduction = env.APP_ENV === 'production';
