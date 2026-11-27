# Phone sign-in: auth API

One flow for everyone. **An existing number always signs in to its account; a new number gets an
account only after proving the number and giving a name.** There is no separate "sign up", and no
endpoint reveals whether a number is registered.

The local implementation (`src/features/auth/data/localAuthRepository.ts`) follows these rules
exactly and is the reference until the backend exists.

## 1. Request a code: `POST /v1/auth/otp`
Request `{ "phone": "+919000000001" }` (E.164).
Response 200 (identical for known and unknown numbers):
```json
{
  "challengeId": "otp_3f2a…",
  "phone": "+919000000001",
  "codeLength": 6,
  "expiresAt": "2026-11-18T10:05:00.000Z",
  "resendAvailableAt": "2026-11-18T10:00:30.000Z"
}
```
Errors: `invalid_phone`, `otp_rate_limited`.

## 2. Verify: `POST /v1/auth/otp/verify`
Request `{ "challengeId": "otp_3f2a…", "code": "123456" }`.
- Existing number → `{ "status": "signed_in", "user": User, "tokens": Tokens }`
- New number → `{ "status": "profile_required", "registrationToken": "…" }` (no account yet)

Errors: `otp_invalid`, `otp_expired`, `otp_attempts_exceeded`.

## 3. Create the account (new numbers only): `POST /v1/auth/register`
Request `{ "registrationToken": "…", "displayName": "Priya Sharma" }` → `{ "user": User, "tokens": Tokens }`.
If the number was registered meanwhile (another device), this signs in to **that** account.
Errors: `invalid_name`, `registration_expired`.

## Sessions
- `POST /v1/auth/refresh` `{ "refreshToken" }` → `{ "user", "tokens" }`. Rotates the refresh token;
  replaying a rotated token revokes all of the user's sessions. Error: `session_invalid`.
- `POST /v1/auth/logout` `{ "refreshToken" }` → 204. Idempotent.

## Shapes
```json
User   = { "id": "usr_…", "phone": "+91…", "displayName": "…",
           "permissions": ["wishlist:use", "seller:apply"],
           "seller": null | { "id": "sel_…", "storeName": "…", "status": "pending|approved|rejected|suspended" } }
Tokens = { "accessToken": "…", "refreshToken": "…" }
Error  = HTTP 4xx with { "code": "<one of the codes above>" }
```
**`permissions` are decided by the server** and drive the app's tabs and buttons; the server must
still enforce them on every request. Current names: `wishlist:use`, `seller:apply`,
`seller:dashboard`, `seller:manage-products` (unknown names are ignored by older apps).

## Rules the backend must enforce
| Rule | Value in the local implementation |
|---|---|
| Code length / lifetime | 6 digits / 5 minutes, single use, CSPRNG |
| Wrong codes per challenge | 5 (atomic counter), then the challenge is burned |
| Resend cooldown / codes per number per hour | 30 s / 5 |
| A new code supersedes older unused ones | yes |
| Registration ticket lifetime | 10 minutes, single use |
| One account per number | UNIQUE(phone) |
| Code storage | hash only (local: scrypt N=2¹⁴, salted by challenge id) |
| Development builds only | the code is returned as `devCode` because there is no SMS |
