# Bag, addresses and orders API

The app is built against these shapes today (local implementation:
`src/features/orders/data/*`, the reference until the backend exists). **All money is integer paise**
with an ISO currency code; the server computes every total.

## Bag
| Call | Request | Response |
|---|---|---|
| `GET /v1/cart` | | `Cart` |
| `POST /v1/cart/items` | `{ "variantId", "quantity" }` (adds to the existing line) | `Cart` |
| `PUT /v1/cart/items/:variantId` | `{ "quantity" }` (0 removes) | `Cart` |

```json
Cart = { "lines": [CartLine], "currency": "INR",
         "totals": { "itemCount": 2, "subtotalMinor": 159800, "shippingMinor": 0,
                     "totalMinor": 159800, "freeShippingRemainingMinor": 0 } }
CartLine = { "variantId", "productId", "title", "sellerName", "size", "colour", "thumbnailUrl",
             "unitPrice": { "amountMinor": 79900, "currency": "INR" }, "quantity": 2, "stock": 5 }
```
The bag stores only variant + quantity: prices and stock are always read live.

## Addresses
`GET /v1/addresses` → `[Address]` (default first) · `POST /v1/addresses` · `PUT /v1/addresses/:id` ·
`DELETE /v1/addresses/:id` · `POST /v1/addresses/:id/default`.
```json
Address = { "id", "fullName", "phone": "+91…", "line1", "line2"?, "city", "state",
            "pincode": "560001", "isDefault": true }
```
Validation (India): name/line1/city/state required (≤ 60/120 chars), phone `+91[6-9]XXXXXXXXX`,
PIN `[1-9]XXXXX`. Max 10 addresses; the first is the default; deleting the default promotes another.

## Orders
`POST /v1/orders` with header `Idempotency-Key: <uuid>` and body `{ "addressId", "expectedTotalMinor" }`
→ `Order` (exact schema: [openapi.yaml](openapi.yaml)).
The server, in one transaction: returns the existing order for a repeated key; checks the address
belongs to the caller; re-reads prices and stock; refuses with `price_changed` when the total differs
from `expectedTotalMinor`; rejects `out_of_stock` (with `variantIds`); takes the stock with conditional
updates (concurrent buyers can't oversell); stores a SNAPSHOT of items and address; removes only the
purchased lines from the bag.

`GET /v1/orders` → `[OrderSummary]` (newest first) · `GET /v1/orders/:id` → `Order` (404 for other users).
```json
Order = { "id", "status": "placed|shipped|delivered|cancelled", "paymentMethod": "cod",
          "placedAt": "2026-11-18T12:10:00.000Z",
          "items": [{ "variantId", "productId", "title", "sellerName", "size", "colour",
                      "unitPrice": Money, "quantity": 1, "lineTotal": Money }],
          "subtotal": Money, "shipping": Money, "total": Money, "shipTo": AddressInput }
```

## Pricing rules (current values)
| Rule | Value |
|---|---|
| Prices | GST inclusive (no tax line) |
| Shipping | ₹99 (9 900 paise) below ₹999 subtotal, free at or above |
| Quantity per line | 1–10, never above stock |
| Lines per bag | 50 |
| Payment | Cash on delivery (online payment: later phase) |

## Error codes
`cart_empty`, `cart_full`, `out_of_stock` (+ `variantIds`), `quantity_invalid`, `product_unavailable`,
`address_required`, `address_invalid`, `address_limit`, `checkout_unavailable`.
Permissions: `cart:use` (bag, placing orders), `orders:view` (addresses, history).
