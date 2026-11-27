# Phase 23: Admin operations & support

**Goal:** Run the marketplace day to day.

**Status:** idea (not started). Review, reorder or cut freely.

## Features
- Role-based admin (super admin, ops, support, finance) with SSO + MFA
- Catalog moderation queue (new/edited products), takedowns
- User & seller management (suspend, notes), order lookup, manual refunds
- Customer support: ticket inbox, macros, order context; FAQ/help center content
- Audit log viewer

## Data & API (backend)
- `admin_users`, `admin_roles`, `audit_log`, `tickets`, `ticket_messages`
- Contract first: add operations to `docs/api/openapi.yaml` (+ `x-repository-method`).

## Clients
| Mobile (BrandApp) | Web (customer) | Admin web |
|---|---|---|
| Help center + 'contact support' from order. | Same. | All of the above. |

## Done when
- [ ] Every admin action audited (test)
- [ ] Least-privilege roles verified
- [ ] Backend e2e, web and mobile tests green; Maestro flows updated; docs + PROJECT_CONTEXT updated

## Risks / open questions
- Admin account takeover → SSO/MFA mandatory

## Depends on
- Phase 16
