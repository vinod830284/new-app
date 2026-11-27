# BrandApp web (buyer + seller)

The customer website: **the same buyer and seller experience as the mobile app**, same API (`../backend`),
same design system and the SAME colours as the app (monochrome grey/black from `../BrandApp/config/app-config.json`), glass, pill controls; phone layout with a floating tab bar,
desktop layout (≥ 960px) with a top bar, side filters and a sticky buy box. Vite + React 19 + TypeScript +
TanStack Query + React Router 7. The admin panel is a separate site (`../admin-web`).

```bash
npm install
npm run dev        # http://localhost:5173  (needs the API: cd ../backend && npm run dev)
npm test           # vitest: api client (single-flight refresh), money parsing, sign-in flow
npm run build      # typecheck + production bundle
```
Sign in with the demo numbers (`../LOCAL_CREDENTIALS.md`); in development the code is shown on screen.

## What's in it
| Buyer | Seller (after admin approval; switch on the Account tab) |
|---|---|
| Phone + code sign-in (new numbers add a name) | Dashboard (revenue, open orders, products, stock) |
| Shop: categories, search, filter drawer (sort, size, colour, brand), infinite grid | Products by status (live / drafts / archived) |
| Product: photos, colour + size with stock, add to bag, wishlist heart | Product editor: photos (resized in the browser to the app's limits), sizes × colours stock grid, price in ₹, save draft / publish, stock-conflict reload |
| Wishlist, Bag (quantities, stock warnings, totals), Checkout (addresses, COD, idempotent place order, price-changed handling) | Received orders (only your lines), mark shipped |
| My orders + detail, Account (seller application, sign out) | |

## Security
- Access token in memory only. The refresh token is an **httpOnly, SameSite=Strict cookie** scoped to
  `/v1/auth`, so page scripts never see it. The API uses the cookie only for requests with `X-Client: web`.
- Same-origin via the Vite proxy (`/v1` → `:3100`); production serves web and API under one site.
- Every API response is validated with zod; error codes map to the app's messages.
- Seller routes exist only when the server grants `seller:manage-products`.

## Layout
`src/lib/` api client, zod schemas, queries (TanStack), formatting, messages, photo resize ·
`src/auth/session.tsx` session + role · `src/ui/` header, chips, fields, product card, icons ·
`src/pages/buyer|seller/` screens · `src/styles.css` design tokens (same values as the app theme).
