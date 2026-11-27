import { z } from 'zod';

/** Every setting the API reads, validated once at startup (fail fast, never half-configured). */
const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3100),
    DATABASE_URL: z.string().startsWith('postgresql://'),
    JWT_ACCESS_SECRET: z.string().min(32),
    OTP_PEPPER: z.string().min(32),
    OTP_DEV_ECHO: z
      .enum(['true', 'false'])
      .default('false')
      .transform(value => value === 'true'),
    ADMIN_EMAIL: z.email(),
    ADMIN_PASSWORD: z.string().min(12),
    /**
     * Sign-in code limits. Defaults are the production rules; development may relax them (end-to-end
     * runs sign the same demo numbers in back to back). Production refuses anything weaker.
     */
    OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().int().min(0).max(600).default(30),
    OTP_MAX_PER_HOUR: z.coerce.number().int().min(1).max(10_000).default(5),
    CORS_ORIGINS: z
      .string()
      .default('')
      .transform(value => value.split(',').map(origin => origin.trim()).filter(Boolean)),
  })
  .refine(env => !(env.NODE_ENV === 'production' && env.OTP_DEV_ECHO), {
    message: 'OTP_DEV_ECHO must be false in production',
  })
  .refine(env => env.NODE_ENV !== 'production' || (env.OTP_RESEND_COOLDOWN_SECONDS >= 30 && env.OTP_MAX_PER_HOUR <= 5), {
    message: 'OTP limits may not be relaxed in production',
  });

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

export function env(): Env {
  if (!cached) {
    const result = schema.safeParse(process.env);
    if (!result.success) {
      throw new Error(`Invalid environment: ${z.prettifyError(result.error)}`);
    }
    cached = result.data;
  }
  return cached;
}

/** Tests change process.env between suites. */
export function resetEnvForTests(): void {
  cached = undefined;
}
