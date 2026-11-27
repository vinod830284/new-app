# Future phases (13–31)

Twenty phases after Phase 11 (commerce experience v1), based on how large Indian fashion marketplaces work
(patterns only; BrandApp keeps its own design). Each file has: goal, features, data & API, mobile / web /
admin work, done-when checks, risks and dependencies. Order is a proposal: review and reorder freely.
Summary of patterns: `../COMMERCE_ROADMAP.md`. Current status: `../ROADMAP.md`.

| Phase | Theme | Goal | Depends on |
|---|---|---|---|
| 12 ✅ | [Listing & search v2](12-listing-search-v2.md) (done 2026-11-25) | Help shoppers narrow a growing catalog in seconds. | Phase 11 |
| 13 | [Product page v2](13-product-page-v2.md) | Remove every doubt before 'Add to bag'. | Phase 12; courier choice (Phase 16) |
| 14 | [Cart & checkout v2](14-cart-checkout-v2.md) | Fewer drop-offs between bag and order. | Phase 11 |
| 15 | [Payments (Razorpay)](15-payments.md) | Accept UPI, cards, net banking and wallets safely, alongside COD. | Phase 14; Razorpay account (user) |
| 16 | [Fulfilment & order tracking](16-fulfilment-tracking.md) | Buyers always know where their order is; sellers ship on time. | Phase 15 |
| 17 | [Returns, exchanges & refunds](17-returns-refunds.md) | Make returns easy enough that people dare to buy clothes online. | Phases 15–16 |
| 18 | [Ratings & reviews](18-reviews-ratings.md) | Social proof from verified buyers. | Phase 16; S3 (Phase 27) |
| 19 | [Notifications](19-notifications.md) | Tell people what matters, on the channel they chose. | Phase 16; Firebase/APNs credentials |
| 20 | [Personalisation & recommendations](20-personalisation.md) | Show each shopper the products they are most likely to want. | Phases 12, 30 |
| 21 | [Seller center v2](21-seller-center-v2.md) | Let real brands manage hundreds of products efficiently. | Phase 27 (S3) |
| 22 | [Seller payouts & finance](22-seller-finance.md) | Pay sellers correctly and on time, with GST compliance. | Phases 15–17 |
| 23 | [Admin operations & support](23-admin-ops.md) | Run the marketplace day to day. | Phase 16 |
| 24 | [CMS & merchandising](24-cms-merchandising.md) | Marketing changes the home and campaigns without a release. | Phase 11 (config-driven home) |
| 25 | [Promotions & loyalty](25-promotions-loyalty.md) | Grow repeat purchases without breaking margins. | Phases 14–15 |
| 26 | [Search & discovery infrastructure](26-search-infra.md) | Search that understands Indian shoppers. | Phases 12, 27 |
| 27 | [Production readiness](27-production-readiness.md) | Go live safely on AWS (Mumbai). | User accounts: AWS, Apple, Google, Sentry, PostHog, SMS |
| 28 | [Performance & scale](28-performance-scale.md) | Stay fast during sales. | Phase 27 |
| 29 | [Security & compliance](29-security-compliance.md) | Protect customers and meet Indian law. | Phase 27 |
| 30 | [Analytics & growth](30-analytics-growth.md) | Decide with data. | Phases 27, 29 |
| 31 | [Localisation & accessibility](31-localisation-accessibility.md) | Reach Bharat, not only metros. | Phase 24 |

## How to use these files
- Pick the next phase → turn its checklist into tasks with the `roadmap-phase` skill.
- Agents per area: `backend-builder`, `mobile-builder`, `web-builder`, `admin-builder`, then `design-guardian` + `verifier` (see the workspace `CLAUDE.md`).
- Update the phase file's **Status** line and `../ROADMAP.md` when a phase starts or ends.
