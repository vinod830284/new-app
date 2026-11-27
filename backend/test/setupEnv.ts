import { config } from 'dotenv';

// Tests always run against the TEST database, never the dev one.
config({ quiet: true });
process.env.NODE_ENV = 'test';
process.env.OTP_DEV_ECHO = 'true';
// Production sign-in limits in tests, whatever the local .env relaxes.
process.env.OTP_RESEND_COOLDOWN_SECONDS = '30';
process.env.OTP_MAX_PER_HOUR = '5';
if (!process.env.TEST_DATABASE_URL) throw new Error('TEST_DATABASE_URL missing (see .env.example)');
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
