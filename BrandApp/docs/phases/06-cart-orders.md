# Phase 6: Cart and orders

**Status:** ✅ Done (2026-11-18). Verified on the iOS simulator (Maestro 5/5).

## 1. Goal
Bag, delivery addresses, place order (dummy payment: cash on delivery), order history.

**Done when:** totals are computed in integer paise, tested.

## 2. What was built
| Deliverable | Files |
|---|---|
| Schema: cart items, addresses, orders (+ snapshot of items and address), money CHECKs | `src/core/database/migrations/0005_orders.ts` |
| Pricing in integer paise (line totals, subtotal, shipping, free-shipping hint), safe-integer guards | `src/features/orders/model/pricing.ts` |
| Bag repository: live prices/stock, stock + quantity limits, per-user | `features/orders/data/cartRepository.ts` |
| Address book: India validation, default handling, per-user | `data/addressRepository.ts`, `model/addressForm.ts` |
| Orders: transactional, idempotent placement with conditional stock decrement; history and detail | `data/orderRepository.ts` |
| Hooks (per-user cache keys, one idempotency key per checkout visit) | `hooks/orderQueries.ts` |
| Screens: Bag (tab with count badge), Checkout, Address form, Order placed, Orders, Order detail | `features/orders/screens/*` |
| Add to bag on the product page (composed in by navigation) | `components/AddToBagBar.tsx`, `catalog/screens/ProductDetailScreen.tsx` |
| Checkout gated on integrity checks (R5) and the `checkout` kill switch; capture protection on PII screens | `core/security/{integrity,securityStore}.ts`, `CheckoutScreen.tsx` |
| New server permissions `cart:use`, `orders:view`; Bag tab in the config | `auth/model/permissions.ts`, `config/app-config.json` |
| Test DB driver queues transactions like op-sqlite | `src/test/sqlJsDatabase.ts` |
| API contract | `docs/api/orders.md` |

## 3. How it works
```
Product ─ size ─► Add to bag ─► cart_items(variant, qty)        prices & stock always read live
Bag ─► computeTotals(lines) (paise) ─► Checkout
Checkout: address (owned) + COD ─► Place order ── idempotency key per visit
  placeOrder (ONE transaction): existing key? return it
    → address owned? → read cart (live) → stock ≥ qty? → computeTotals
    → INSERT order + items (snapshot) → UPDATE stock … WHERE stock ≥ qty (each line)
    → DELETE cart → COMMIT        (any failure → ROLLBACK, nothing changed)
```

## 4. Decisions
| Decision | Why | Rejected |
|---|---|---|
| Integer paise everywhere + DB CHECKs (`total = subtotal + shipping`, `line = unit × qty`) | Floats drift; the database refuses inconsistent money | Decimal libraries, floats |
| Server prices the order (repository), screen shows an estimate | A client can't choose its own price | Trusting the bag on screen |
| Bag stores variant + quantity only | Price changes and stock always current | Copying prices into the bag |
| Orders snapshot items and address | History never changes when products or addresses do | Joining live tables |
| Idempotency key per checkout visit, UNIQUE per user | Double taps / retries / flaky networks never create two orders | Disabling the button only |
| Conditional stock decrement in the transaction | Two buyers can't both get the last unit | Read-then-write |
| Cash on delivery only | Payment gateway needs the backend (and PCI scope) | Fake card form |
| Checkout waits for integrity checks; fail open if monitoring couldn't start | R5; an SDK failure must not stop all sales (it is reported) | Always fail closed |
| `popTo` to return to tabs | React Navigation 7 `navigate` no longer goes back | `navigate` |

## 5. Security review
No separate audit. Covered by tests: per-user isolation of bag, addresses and orders; foreign address
refused; foreign order id → not found; malformed idempotency keys rejected; injection-safe ids in links;
oversell race; idempotent concurrent placement. R5 (checkout before integrity verdict) closed.
Checkout, address form and order detail use capture protection (Android).

## 6. Verification
| Check | Result |
|---|---|
| `npm run validate` | ✔ 358 tests, 53 suites; new gates `orders/data` 95% (100% lines), `orders/model` 95% |
| Pricing | ✔ exact sums (no float drift), shipping threshold boundaries, invalid money/quantities rejected |
| Placement | ✔ totals/snapshot/stock/cart; idempotent concurrent retries → 1 order; last-unit race → exactly 1 order; empty cart, foreign address and shortage roll back fully |
| Navigator integration | ✔ product → bag (badge, +1) → checkout → address (validation) → order → confirmation → detail; integrity gate; kill switch; foreign order link |
| **Maestro `npm run e2e`** | ✔ 5/5 (new: 05-checkout) |
| Screenshots | ✔ bag, checkout, confirmation, order detail; ₹799 + ₹99 shipping = ₹898 shown exactly |

Found and fixed on device: the address form had no "Next" key chaining (fields under the keyboard
couldn't be reached by tapping); now Return moves through the fields and the PIN pad's Done submits.
Phones now format by default (`+91 90000 00001`); order numbers are short (`#B07F1AB6`).

## 7. Known gaps and follow-ups
- Online payment (UPI/cards) with the backend and a payment provider; refunds; cancellations.
- Order status changes come from the backend (sellers ship in Phase 7).
- Non-transaction reads can run while a transaction is open on the single connection (op-sqlite); fine
  locally, the backend is the real source of truth.
- Android E2E pass and low-end device performance: Phase 8.

## 8. How to extend
- New price rule (e.g. COD fee, coupons): add it to `computeTotals` + tests first, then the DB columns.
- New payment method: extend `payment_method` (migration), `PaymentMethod`, and the checkout section.
