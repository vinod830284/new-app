# Phase records

One document per roadmap phase: what was built and why, how it works, how it was **verified** (real
commands and results), the decisions taken, and what is still open. Plan and status:
[`../ROADMAP.md`](../ROADMAP.md).

| Phase | Document | Status |
|---|---|---|
| 0 | [Foundation: single brand file, per-environment identity](00-foundation.md) | ✅ |
| 1 | [Secure local storage: encrypted SQLite](01-secure-local-storage.md) | ✅ |
| 2 | [Security hardening: integrity, screen protection, app lock](02-security-hardening.md) | ✅ |
| 3 | [Preferences and localisation engine](03-preferences-localisation.md) | ✅ |
| 4 | [Accounts and roles](04-accounts-roles.md) | ✅ |
| 5 | [Buyer shopping](05-buyer-shopping.md) | ✅ |
| 5b | [Premium UI, config-driven app, phone sign-in](05b-ui-config-phone-auth.md) | ✅ |
| 6 | [Cart and orders](06-cart-orders.md) | ✅ |
| 7 | [Seller tools](07-seller-tools.md) | ✅ |
| 8 | Audit and polish | ✅ [08-audit-polish.md](08-audit-polish.md) |
| 9 | Backend hand-off (+ glass UI v2) | ✅ [09-backend-handoff.md](09-backend-handoff.md) |
| 10 | Backend build + cutover (+ customer web, admin web) | ✅ [10-backend-build.md](10-backend-build.md) |
| 11 | Commerce experience v1 | ✅ [11-commerce-v1.md](11-commerce-v1.md) |
| 12 | Listing & search v2 | ✅ [12-listing-search-v2.md](12-listing-search-v2.md) |
| 13–31 | Future phases | ideas: [`../future/`](../future/README.md) |

## Template for new phase documents
Every phase ends by adding `NN-<slug>.md` with these sections (the `roadmap-phase` skill enforces this):

1. **Goal**: the roadmap row and its *Done when* criterion.
2. **What was built**: the deliverables with file paths.
3. **How it works**: data and control flow; a diagram if it helps.
4. **Decisions**: each choice with its reason and the alternative rejected.
5. **Security review**: findings and what was done about each (fixed, accepted, or deferred to a phase).
6. **Verification**: exact commands and real results (tests, builds, on-device checks). Nothing unverified is claimed.
7. **Known gaps and follow-ups**: which phase picks each one up.
8. **How to extend**: the steps a developer follows to build on this phase.
