# Phase 29: Security & compliance

**Goal:** Protect customers and meet Indian law.

**Status:** idea (not started). Review, reorder or cut freely.

## Features
- DPDP Act: consent manager, purpose-based processing, data export & deletion requests, retention policies
- Pen test (mobile, API, web), dependency and container scanning, WAF + bot protection
- Fraud checks: velocity rules on orders/OTP/coupons, device fingerprint (privacy-safe)
- Security monitoring and incident response runbook

## Data & API (backend)
- `consents`, `data_requests`
- Retention jobs
- Contract first: add operations to `docs/api/openapi.yaml` (+ `x-repository-method`).

## Clients
| Mobile (BrandApp) | Web (customer) | Admin web |
|---|---|---|
| Privacy center screen. | Privacy center page. | Data request handling + audit. |

## Done when
- [ ] Export/delete requests fulfilled within the legal window
- [ ] Pen test findings fixed or accepted with owner
- [ ] Backend e2e, web and mobile tests green; Maestro flows updated; docs + PROJECT_CONTEXT updated

## Risks / open questions
- Legal review needed (user/lawyer)

## Depends on
- Phase 27
