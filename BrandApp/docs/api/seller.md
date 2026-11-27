# Seller API

Local implementation and reference: `src/features/seller/data/sellerRepository.ts`. Every endpoint
requires `seller:manage-products` (dashboard: `seller:dashboard`), takes the seller from the session
(never from the request) and only touches that seller's rows. Money is integer paise.

| Call | Request | Response |
|---|---|---|
| `GET /v1/seller/dashboard` | | `{ storeName, products: {active, draft, archived}, unitsInStock, openOrders, revenue: Money }` |
| `GET /v1/seller/products?status=` | | `[{ id, title, status, price, thumbnailUrl, variantCount, unitsInStock }]` |
| `GET /v1/seller/products/:id` | | `SellerProduct` (404 if not yours) |
| `POST /v1/seller/products` | `ProductInput` + `status` | `SellerProduct` |
| `PUT /v1/seller/products/:id` | `ProductInput` + `status` | `SellerProduct` |
| `POST /v1/seller/products/:id/status` | `{ "status": "draft|active|archived" }` | `SellerProduct` |
| `PUT /v1/seller/variants/:id/stock` | `{ "stock": 0..9999 }` | 204 |
| `POST /v1/seller/uploads` (backend phase) | `{ contentType }` | `{ uploadUrl, imageUrl }` (presigned S3) |
| `GET /v1/seller/orders` | | `[ReceivedOrder]` (only orders with your lines; only your lines) |
| `GET /v1/seller/orders/:id` | | `ReceivedOrder` (404 if none of your lines) |
| `POST /v1/seller/orders/:id/ship` | | `ReceivedOrder`; error `not_shippable` |

```json
ProductInput = { "title": "3–120 chars", "description": "≤ 2000", "categoryId": "cat_…",
                 "priceMinor": 129900,
                 "variants": [{ "size": "M", "colour": "Navy", "stock": 5 }],
                 "images": ["https://…" ] }
ReceivedOrder = { "id", "placedAt", "status", "total": Money (your share),
                  "items": [{ "variantId", "title", "size", "colour", "quantity", "lineTotal": Money,
                              "fulfilment": "pending|shipped|cancelled" }],
                  "shipTo": { "fullName", "phone", "line1", "line2"?, "city", "state", "pincode" } }
```

Rules: price ₹1–₹1,00,000 (up to 2 decimals); 1–40 variants, unique (size, colour), sizes from the
category's size group; stock 0–9999; ≤ 6 photos; **publishing needs ≥ 1 photo**. Editing matches
variants by (size, colour) so existing variant ids (in buyers' bags) survive. Shipping marks the
seller's pending lines; the order becomes `shipped` when no line is pending.
Errors: `invalid` (with per-field keys), `not_found`, `not_shippable`, `not_allowed`.
