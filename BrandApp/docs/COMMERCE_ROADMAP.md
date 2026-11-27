# Commerce roadmap (what large fashion marketplaces do, and when we do it)

_Written 2026-11-19 after the user asked for an experience "like the big Indian e-commerce apps" and
for future-proof thinking. We copy **patterns**, never anyone's name, logo, colours or assets: BrandApp
keeps its own monochrome look on mobile, web and admin._

## 1. Patterns that make shopping apps work
| Area | Pattern | Why it matters |
|---|---|---|
| Discovery | Search bar always at the top; category strip (round images); banner carousel; curated rows ("Under ₹999", "New in", "Top rated", brands) | Users decide in the first screen; rows are cheap to add from a CMS |
| Product card | Image, brand, title, **price + struck-out MRP + % off**, **rating ★ and count**, wishlist heart, "only N left" | Price anchoring and social proof drive clicks |
| Listing | Sticky sort/filter bar; sorts: relevance, popularity, price, discount, newest; filter chips with counts; infinite scroll | Fast narrowing in large catalogs |
| Product page | Gallery with zoom; size selector with stock; size chart + "fits true to size"; offers; **delivery date by PIN code**; returns policy; ratings & reviews with photos; similar products | Removes doubt before buying |
| Cart / checkout | Price breakdown (MRP, discount, coupon, delivery, total savings); move to wishlist; coupons; address book; UPI/cards/COD; order confirmation | Trust + fewer drop-offs |
| After purchase | Order tracking timeline; cancel / return / exchange windows; refunds; invoice (GST); rate & review prompt | Repeat customers |
| Personalisation | Recently viewed, recommendations, price-drop alerts on wishlist, notifications | Retention |
| Seller side | Catalog bulk upload, inventory alerts, order SLA, returns handling, payouts, analytics | Marketplace supply |
| Admin side | Seller KYC/approval, catalog moderation, banners/CMS, coupons, disputes, refunds, reports, audit log | Operations |
| Platform | Feature flags, A/B tests, analytics funnel, search index, image CDN, caching, rate limits, fraud checks | Scale and safety |

## 2. Data model we must keep room for (future-proof decisions)
- **Pricing**: every product has `price` (selling) and `mrp` (maximum retail price, ≥ price); discount % is
  derived, never stored. Later: price history (price-drop alerts), per-variant prices (column exists).
- **Ratings**: `rating.average` + `rating.count` on products now (seeded); later a `reviews` table
  (only verified buyers after delivery, one per order line, moderation status, photos).
- **Promotions**: coupons (code, rules, limits, validity), offers (bank/UPI), applied in `computeTotals` on
  the SERVER only; the app sends `expectedTotalMinor` as today.
- **Fulfilment**: order line state machine (placed → packed → shipped → out for delivery → delivered →
  return requested → returned/refunded), events table for the tracking timeline, PIN-code serviceability.
- **CMS**: home layout (banners, rows, category strip) in the app-config response (`home` section) so
  marketing changes it without a release; admin web edits it later.
- **Search**: Postgres full-text first (trigram + tsvector), a search service later; suggestions endpoint.
- **Identity**: phone OTP stays; add email for invoices; addresses already per user.

## 3. Phases
Phase 11 (now): commerce experience v1. Phases **12–31**: one file each in [`future/`](future/README.md)
(listing & search, product page, checkout, payments, fulfilment, returns, reviews, notifications,
personalisation, seller center, seller finance, admin ops, CMS, promotions, search infra, production
readiness, performance, security & compliance, analytics, localisation & accessibility).
