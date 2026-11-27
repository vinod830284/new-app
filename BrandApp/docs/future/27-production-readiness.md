# Phase 27: Production readiness

**Goal:** Go live safely on AWS (Mumbai).

**Status:** idea (not started). Review, reorder or cut freely.

## Features
- S3 + CloudFront for photos (presigned uploads, server re-encode)
- SMS provider (Firebase Phone Auth or MSG91 + DLT), device attestation
- Signed app-config + certificate pinning
- AWS: ECS/Fargate API, RDS Postgres (Multi-AZ), Secrets Manager, CI/CD with migrations
- Monitoring: Sentry + PostHog keys, CloudWatch alarms, uptime checks; backups + restore drill

## Data & API (backend)
- Infra as code (Terraform/CDK)
- `/v1/seller/uploads` implemented
- Contract first: add operations to `docs/api/openapi.yaml` (+ `x-repository-method`).

## Clients
| Mobile (BrandApp) | Web (customer) | Admin web |
|---|---|---|
| Release builds against staging/prod. | Deployed behind CloudFront. | Separate admin host with SSO. |

## Done when
- [ ] Staging used end-to-end by app, web and admin
- [ ] Restore from backup tested
- [ ] Release gate passes in CI
- [ ] Backend e2e, web and mobile tests green; Maestro flows updated; docs + PROJECT_CONTEXT updated

## Risks / open questions
- Cost; secrets handling (never the user's root keys)

## Depends on
- User accounts: AWS, Apple, Google, Sentry, PostHog, SMS
