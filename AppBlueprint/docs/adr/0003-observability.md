# ADR 0003 — Vendor-neutral facades for crash reporting, analytics and logging

**Status:** Accepted

**Decision.** Sentry (crashes, native + JS, performance) and PostHog (product analytics) are used behind
`core/monitoring/crashReporter.ts` and `core/analytics/analytics.ts`. Application code never imports a
vendor SDK. Analytics events are a typed tracking plan (`events.ts`). All outbound data is redacted.

**Consequences.** Swapping vendors (e.g. to Crashlytics/Firebase Analytics) touches one file each. Release
builds are blocked unless DSN/keys are configured (`scripts/check-release-env.js`).
