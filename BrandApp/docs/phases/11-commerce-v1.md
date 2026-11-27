# Phase 11: Commerce experience v1

**Status:** ✅ Done (2026-11-20). Mobile, web and backend; Maestro 6/6 against the backend.

## 1. Goal
User: "better mobile and web UI like the big e-commerce apps, a better bottom tab, agents for backend /
website / admin, and think about the future". Patterns only (no copied branding); the mobile palette stays.

## 2. What was built
| Area | Deliverable | Where |
|---|---|---|
| Planning | Commerce patterns study + data-model rules; **20 future phases** (12–31), one file each | `docs/COMMERCE_ROADMAP.md`, `docs/future/*.md` |
| Agents | Workspace-level agents: `mobile-builder`, `backend-builder`, `web-builder`, `admin-builder`, `design-guardian` (+ explorer, verifier, doc-keeper, reviewers); workspace `CLAUDE.md` with routing | `../.claude/agents/`, `../CLAUDE.md` |
| Data | Every product has **MRP** (≥ price; discount % derived, never stored) and a **rating summary**; seeded with one formula on both sides (parity test) | backend migration `*_commerce` (+ CHECK mrp ≥ price), `prisma/seed-data.ts`; app migration `0007_commerce`, `catalogExtras.ts`, seed v2 |
| Contract | `ProductSummary`/`Product`: `mrp`, `rating {average, count}` | `docs/api/openapi.yaml` |
| Mobile home | Search bar, round category strip, banner carousel (dots), curated rows ("Under ₹999", "New in", "Ethnic wear") — all from the app config `home` section (images on an allow-listed host); compact header | `HomeSections.tsx`, `remoteConfig.schema.ts` (`home`), `config/app-config.json`, `ShopScreen.tsx` |
| Mobile cards / product | Price + struck MRP + "% off"; rating chip (★ 4.3 \| 2.1k); product page price block + rating | `PriceTag.tsx`, `ProductCard.tsx`, `ProductDetailScreen.tsx`, `model/pricing.ts` |
| Tab bar | SVG icons (react-native-svg) with filled active variants, pill behind the active icon, sentence-case labels, ringed bag badge, press feedback | `shared/ui/Icon.tsx`, `navigation/AppTabBar.tsx` |
| Web | Same home blocks from `/v1/app-config` (`home`), same cards/price/rating, compact header + search bar on phones, same tab bar | `web/src/lib/home.ts`, `ShopPage.tsx`, `ProductCard.tsx`, `ProductPage.tsx`, `App.tsx`, `styles.css` |

## 3. Decisions
| Decision | Why |
|---|---|
| Home layout lives in the app config, read by mobile AND web | Marketing changes both without a release; CMS editor later (Phase 24) |
| MRP stored, discount derived | No inconsistent "% off"; DB CHECK keeps MRP ≥ price |
| Seeded ratings now, verified reviews in Phase 18 | UI and contract ready; numbers replaced by real reviews later |
| Rails use their own test ids (`home-product-…`) | Unique ids with the same product in a rail and the grid |
| Category strip ids `shop-category-<id>`; chips shown once filtering | Keeps Maestro flows stable |

## 4. Verification
| Check | Result |
|---|---|
| Mobile `npm run validate` | ✔ 447 tests, 64 suites, coverage gates (new: pricing, catalogExtras parity, home-query mapping) |
| Backend `npm test` | ✔ 33/33 (new: MRP ≥ price on every product, seeded values match the app) |
| Contract | ✔ Redocly lint clean; mobile contract test green |
| Maestro `npm run e2e` (against the backend) | ✔ 6/6 |
| Simulator screenshots | Home (search, categories, banner, rows), cards with rating/MRP/% off, new tab bar |
| Web | ✔ 15 tests, build; headless-Chrome run ✔ (phone + desktop + dark): home blocks, product page price/rating, tab bar v2 |

## 5. Gaps → next phases
Seller MRP field (Phase 12), sorts by popularity/discount (12), web copy on i18n (31), real reviews (18).
