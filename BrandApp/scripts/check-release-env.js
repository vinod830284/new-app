#!/usr/bin/env node
/**
 * Release gate: fails the build when a staging/production env file is missing the
 * values that mandatory production capabilities depend on (crash reporting,
 * analytics, HTTPS-only backends). Run by CI and by the release:* npm scripts.
 *
 *   node scripts/check-release-env.js production
 */
const fs = require('fs');
const path = require('path');

const env = process.argv[2];
const RELEASE_ENVS = ['staging', 'production'];
if (!env) {
  console.error('Usage: check-release-env.js <development|qa|staging|production>');
  process.exit(2);
}

const file = path.join(__dirname, '..', `.env.${env}`);
if (!fs.existsSync(file)) {
  console.error(`✖ Missing ${path.basename(file)}`);
  process.exit(1);
}

// Values injected by CI (e.g. SENTRY_DSN secret) override the committed file.
const values = Object.fromEntries(
  fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .map(line => line.replace(/#.*/, '').trim())
    .filter(Boolean)
    .map(line => {
      const i = line.indexOf('=');
      return [line.slice(0, i), line.slice(i + 1)];
    }),
);
for (const key of Object.keys(values)) {
  if (process.env[key]) values[key] = process.env[key];
}

const errors = [];
const required = ['APP_ENV', 'API_BASE_URL', 'CONFIG_API_URL'];
if (RELEASE_ENVS.includes(env)) {
  required.push(
    'SENTRY_DSN',
    'POSTHOG_API_KEY',
    'RASP_WATCHER_EMAIL',
    'RASP_ANDROID_CERT_HASHES',
    'RASP_IOS_TEAM_ID',
  );
}

for (const key of required) {
  if (!values[key]) errors.push(`${key} is required for ${env}`);
}
if (values.APP_ENV && values.APP_ENV !== env) {
  errors.push(`APP_ENV is "${values.APP_ENV}" but the file is for "${env}"`);
}
if (RELEASE_ENVS.includes(env)) {
  for (const key of ['API_BASE_URL', 'CONFIG_API_URL']) {
    if (values[key] && !values[key].startsWith('https://')) {
      errors.push(`${key} must use https:// in ${env}`);
    }
  }
  // Placeholder hosts from the template/dummy phase must never ship to real users.
  const PLACEHOLDER_HOSTS = /(^|\.)(dummyjson\.com|example\.(com|org|net)|invalid|test|localhost)$/i;
  if (env === 'production') {
    for (const key of ['API_BASE_URL', 'CONFIG_API_URL']) {
      try {
        if (values[key] && PLACEHOLDER_HOSTS.test(new URL(values[key]).hostname)) {
          errors.push(`${key} still points at a placeholder host in production (${values[key]})`);
        }
      } catch {
        errors.push(`${key} is not a valid URL in ${env}`);
      }
    }
  }
  if (values.LOG_LEVEL === 'debug')
    errors.push('LOG_LEVEL=debug is not allowed in release environments');
  // The shared Android debug keystore is public: trusting it would accept any re-signed (tampered) build.
  const DEBUG_KEYSTORE_HASH = '+sYXRdwJA3hvue3mKpYrOZ9zSPC7b4mbgzJmdZEDO5w=';
  if ((values.RASP_ANDROID_CERT_HASHES || '').includes(DEBUG_KEYSTORE_HASH)) {
    errors.push(
      'RASP_ANDROID_CERT_HASHES must not contain the debug keystore hash in release environments',
    );
  }
}

if (errors.length) {
  console.error(`✖ .env.${env} is not releasable:\n  - ${errors.join('\n  - ')}`);
  process.exit(1);
}
console.log(`✔ .env.${env} passes the release gate`);
