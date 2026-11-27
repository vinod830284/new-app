# Phase 4: Accounts and roles

**Status:** ✅ Done (2026-11-18). On-device verification found pure-JS password hashing far too slow on
Hermes; hashing now runs natively (see Verification).

## 1. Goal
Sign up / sign in with email and password, password hashing, sessions, one account with a buyer/seller role
switcher, seller application with approval states, permission checks, and the phone/OTP, Google and Apple
flows built but hidden behind flags.

**Done when:** a buyer can never reach seller screens or data (tested).

## 2. What was built
| Deliverable | Files |
|---|---|
| Schema: users, sessions, `sellers.user_id` | `src/core/database/migrations/0002_accounts.ts` |
| Password hashing (scrypt, self-describing format, NFKC, constant-time compare, policy) | `src/features/auth/model/passwords.ts` |
| Native scrypt (OpenSSL via `react-native-quick-crypto`; Node's OpenSSL in Jest) | `src/core/crypto/scrypt.ts`, `src/test/mocks/reactNativeQuickCrypto.js` |
| Tokens (256-bit random, stored as SHA-256 only) | `src/features/auth/model/tokens.ts` |
| Auth repository contract + local SQLite implementation (lockout, rotation, reuse detection) | `model/authRepository.ts`, `data/localAuthRepository.ts` |
| Demo accounts (precomputed hashes; **development builds only**) | `data/demoAccounts.ts`, `src/app/localData.ts` |
| Session lifecycle, sealed session under app lock | `model/authService.ts`, `core/security/appLock/appLockSecret.ts`, `LockScreen.tsx`, `app/AppLockGate.tsx` |
| Permissions used by the data layer | `model/permissions.ts` (`can`, `assertCan`, `effectiveRole`) |
| Sign-in, sign-up, hidden providers behind flags | `screens/LoginScreen.tsx`, `SignUpScreen.tsx`, `components/SignInMethods.tsx`, `model/externalSignIn.ts` |
| Seller feature: application card, dashboard scoped to the seller's own id | `src/features/seller/*` |
| Role gating by screen set | `src/navigation/RootNavigator.tsx`, `SellerTabs.tsx` |

Demo accounts (development builds only): `buyer@demo.test` / `DemoBuyer#2026`, `seller@demo.test` /
`DemoSeller#2026` (approved, owns "Indigo Threads"), `pending@demo.test` / `DemoPending#2026`.

## 3. How it works
```
sign in ─► localAuthRepository.signIn: scrypt verify (dummy hash for unknown emails) ─► new session row
        ─► authService: no stale lock item ─► persist tokens (Keychain; or sealed item if lock is on)
        ─► sessionStore {status, user}  (tokens never in the store)

cold start ─► install guard (fresh install? wipe Keychain incl. lock item) ─► reconcileAppLock
          ─► lock item exists? status = locked (render nothing) ─► unlock ─► resume sealed token
          ─► otherwise resume the stored token (rotation: old token revoked, new one issued)

role ─► effectiveRole(user, requested): 'seller' only for APPROVED sellers
     ─► RootNavigator renders Seller tabs OR buyer tabs; seller routes don't exist for buyers
     ─► every seller query: assertCan(user, 'seller:dashboard') + WHERE seller_id = user's own id
```

## 4. Decisions
| Decision | Why | Rejected |
|---|---|---|
| One account + role switcher | One identity, one wishlist/orders history; selling is a capability | Separate buyer/seller apps or accounts |
| Gate by rendering different screen sets | Unreachable by back navigation and deep links | Hiding buttons / runtime redirects |
| Permission checks in repositories | UI hiding is UX, not security | Checks only in screens |
| Refresh-token rotation + reuse detection | A stolen, replayed token ends every session of that user | Long-lived static tokens |
| Session sealed in the app-lock item | A faked unlock on a hooked device yields no valid session (Phase 2 R1) | Boolean "unlocked" flag |
| scrypt, self-describing hash string | Parameters can rise later without breaking old hashes | Plain SHA-256 / bcrypt in JS |
| scrypt in native code (`react-native-quick-crypto` 1.1.10) | Pure JS took >60 s on Hermes (no JIT). Same RFC 7914 output, so no data migration | Lower parameters (weaker); PBKDF2 in JS (also slow) |
| Same error for unknown email and wrong password | No account enumeration | Distinct messages |

## 5. Security review
Independent read-only audit, verdict **PASS WITH RISKS** (no exploitable vulnerability). What was done:

| Finding | Outcome |
|---|---|
| R1 Reinstall left the sealed session in the iOS Keychain; lock reconciled before the guard ran | ✅ Guard deletes the lock item; `prepareLocalData` runs the guard first. Test added |
| R2 Rotation not atomic (two resumes could both win) | ✅ Conditional `UPDATE … AND revoked_at IS NULL` + row-count check. Test. ⏭ Backend: grace window for the just-rotated token |
| R3 Failed sealed write ignored; tokens kept in memory before the write | ✅ Write result checked; tokens kept only after a successful write. Test |
| R4 Locked accounts answered fast (timing oracle) | ✅ Hash always computed. ⏭ Backend: per-device/IP throttling instead of a hard per-account lock (enumeration, lock-out DoS) |
| R5 Lockout counter race; keyboard "Go" bypassed the busy button | ✅ Atomic increment in a transaction; submit guarded. Test |
| R6 Seller checks trust the in-memory user | Accepted locally (the JS runtime is the trust boundary). ⏭ Backend enforces `seller:*` per request |
| R7 Demo accounts seeded in release builds | ✅ Seeded only when `__DEV__` |
| R8 No absolute session lifetime | ⏭ Backend: carry the family's start time, cap total age |
| P2 Dev approve/reject reachable in release | ✅ Refused unless `__DEV__`. Test |
| P2 Stale sealed item inherited by the next user; toggle could desync | ✅ New sign-ins remove a stale item; the toggle re-reads the Keychain on settle. Test |
| P3 Stored scrypt parameters trusted; length checked before normalisation; no cap at sign-in | ✅ Parameters pinned to a floor and ceiling; policy on NFKC string; 1,024-character cap. Tests |
| P2 Turning app lock off needs no authentication | ⏭ Phase 8 (defence in depth; the app is already unlocked) |
| Access token persisted next to the refresh token | ⏭ Backend: memory-only, short-lived access token |

## 6. Verification
| Check | Result |
|---|---|
| `npm run validate` | ✔ 296/296 tests, 44 suites (after Phase 5); gates `auth/data` 90%, `auth/model` 85%, `seller/data` 90% |
| Role gating | ✔ `RootNavigator.test.tsx`: buyer/pending never get seller tabs; navigating to `Seller` is a no-op for buyers; approved seller sees own dashboard |
| Audit regression tests | ✔ concurrent resume (one wins), concurrent wrong passwords, sealed write failure, stale lock item, dev decision in release, downgraded hash parameters |
| `format:check`, `bundle:check` | ✔ |
| Native scrypt correctness | ✔ RFC 7914 test vector; byte-identical to the JS implementation (so the precomputed demo hashes still verify) — `core/crypto/scrypt.test.ts` |
| **Sign-in on simulator** (debug build, iPhone 17 Pro, iOS 26.4) | First attempt (pure JS): ❌ still spinning after more than 60 s. **After the native switch: ✔ tap → Shop screen in ≈2 s** (Maestro timestamps, including its UI-settle wait) |
| Maestro `npm run e2e` | ✔ 3/3 flows: buyer shopping, invalid login (generic error), seller mode + switch back + product deep link |
| iOS `pod install` + Debug simulator build | ✔ (QuickCrypto 1.1.10, NitroModules 0.37.2, static OpenSSL 3.6.2; env guard OK) |
| Android `assembleStagingRelease` | ✔ |

Bug found by the earlier deep-link test: the Jest `Linking` mock never delivers URLs, so the old "seller deep
link does nothing" test proved nothing. Replaced with link-parsing tests against the real `linking` config
plus `navigationRef` navigation.

## 7. Known gaps and follow-ups
- Measure sign-in on a low-end Android phone (Phase 8); consider raising N once timings are known.
- Hidden providers (OTP/Google/Apple): need provider credentials and backend endpoints.
- Backend items from the audit (R2 grace window, R4 throttling, R6, R8, short-lived access token, breached-password check, argon2id).
- Purge expired/revoked session rows (Phase 8).

## 8. How to extend
- New permission: add it to `Permission` + `can()` + `permissions.test.ts`; call `assertCan` in the repository.
- New seller screen: add it to `SellerTabParamList` + `SellerTabs`; it is unreachable for buyers automatically.
- Backend: implement `AuthRepository` against the API and swap it in `features/auth/data/index.ts`.
