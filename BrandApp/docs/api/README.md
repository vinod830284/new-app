# API contracts

**Machine-readable contract: [openapi.yaml](openapi.yaml)** (OpenAPI 3.1, every operation linked to the
app's repository method with `x-repository-method`; `src/test/openapiContract.test.js` keeps them in step;
lint: `npx @redocly/cli@1 lint docs/api/openapi.yaml`). The pages below explain the behaviour.
How the app moves onto the API, offline rules and conflicts: [../backend/SYNC_STRATEGY.md](../backend/SYNC_STRATEGY.md).

The mobile app is built against these contracts **today**, using dummy data with exactly the same
shape. When the NestJS backend is ready, it implements these responses and the app switches data
sources in one place each (see "Switching to the backend"). Every response is validated in the app
with zod, so a mismatch fails loudly in development instead of rendering wrong data.

| Contract | Dummy source today | App code that parses it |
|---|---|---|
| [App config](app-config.md) `GET /v1/app-config` | `config/app-config.json` (served by `npm run mock:config`, and bundled as the offline default) | `src/core/remoteConfig/remoteConfig.schema.ts` |
| [Phone auth](auth.md) `POST /v1/auth/otp`, `/v1/auth/otp/verify`, `/v1/auth/register`, `/v1/auth/refresh`, `/v1/auth/logout` | `localAuthRepository.ts` (encrypted SQLite) | `src/features/auth/model/authRepository.ts` |
| [Bag, addresses, orders](orders.md) `/v1/cart`, `/v1/addresses`, `/v1/orders` | encrypted SQLite (`features/orders/data`) | `src/features/orders/data/*` |
| [Seller tools](seller.md) `/v1/seller/*` | encrypted SQLite (`features/seller/data`) | `src/features/seller/data/*` |
| Catalog `GET /v1/categories`, `/v1/products`, `/v1/products/summaries`, `/v1/products/:id`, `/v1/catalog/facets`; wishlist `/v1/wishlist` | seeded SQLite (`catalogSeed.ts`) | `src/features/catalog/model/catalogRepository.ts` |

## Switching to the backend
- **App config:** set `CONFIG_API_URL` per environment (`.env.*`). No code change.
- **Auth / catalog / wishlist:** implement the repository interface with `apiClient`
  (`src/core/network/clients.ts`) and change the one line in each feature's `data/index.ts`.
  Screens, hooks and services don't change.
