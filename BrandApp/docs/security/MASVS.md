# OWASP MASVS checklist

Target (see `docs/ROADMAP.md`): **MASVS L1** across the app, plus selected **L2/resilience** controls.
Legend: ✅ implemented and verified · ⚠️ partial · ❌ not yet · N/A not applicable yet (no backend).
Evidence points at code, tests or on-device checks. Each phase record (`docs/phases/`) has the details.

_Last updated: 2026-11-19 (Phase 7: seller tools)._

## MASVS-STORAGE
| Control | Status | Evidence |
|---|---|---|
| Sensitive data only in secure storage | ✅ | Tokens + DB key in Keychain/Keystore (`core/storage/secureStorage.ts`), `WHEN_UNLOCKED_THIS_DEVICE_ONLY`; tokens never in stores (asserted in `authService.test.ts`) |
| Local database encrypted at rest | ✅ | SQLCipher (`core/database/*`). **Simulator check:** random file header, `sqlite3`: "file is not a database", no plaintext strings |
| No sensitive data in logs or crash reports | ✅ | Redaction (`core/monitoring/redact.ts` + tests); console only in `__DEV__`; integrity reports send threat names only, never app lists (`integrity.test.ts`) |
| No sensitive data in backups or device transfer | ✅ | `allowBackup=false` + `data_extraction_rules.xml` (Android 12+); iOS keys are `ThisDeviceOnly` |
| No leftover credentials after reinstall | ✅ | `core/storage/installGuard.ts`; verified on the simulator |
| No sensitive data in app-switcher snapshots | ✅ | iOS: `SceneDelegate` cover; **the snapshots iOS saved are blank** (light + dark). Android 13+: `setRecentsScreenshotEnabled(false)` |
| Screenshots / screen recording of sensitive screens | ⚠️ | **Android:** `useScreenCaptureProtection()` → `FLAG_SECURE` (freeRASP) on Login; tests. **iOS:** no official blocking API; freeRASP's workaround crashed accessibility on iOS 26 and was removed (Phase 5). Password fields are excluded from captures by the OS; recording cover planned (Phase 8). Not yet verified on physical devices |

## MASVS-CRYPTO
| Control | Status | Evidence |
|---|---|---|
| Platform CSPRNG for keys | ✅ | `react-native-get-random-values` (SecRandomCopyBytes / SecureRandom), imported first in `index.js` |
| No hard-coded keys | ✅ | DB key and app-lock secret generated per device; `check-release-env.js` keeps secrets out of env files |
| Vetted crypto only | ✅ | SQLCipher (AES-256, PBKDF2-HMAC-SHA512); Keychain/Keystore. No custom crypto |
| Password hashing (removed in 5b: phone + OTP) | N/A | scrypt (N=2¹⁵, r=8, p=1), random salt, self-describing format, stored parameters pinned to a floor (`passwords.ts` + tests). Runs natively (OpenSSL, `core/crypto/scrypt.ts`; RFC 7914 vector test); sign-in ≈2 s on simulator. ✅ locally; backend: argon2id |

## MASVS-AUTH
| Control | Status | Evidence |
|---|---|---|
| Biometric unlock bound to Keychain/Keystore (not a boolean callback) | ✅ | `core/security/appLock/appLockSecret.ts`: unlock = reading a secret gated by `BIOMETRY_CURRENT_SET_OR_DEVICE_PASSCODE` |
| Re-enrolling biometrics invalidates the biometric path | ✅ | `BIOMETRY_CURRENT_SET…` (passcode fallback stays) |
| Removing the device passcode revokes the lock | ✅ | `WHEN_PASSCODE_SET_THIS_DEVICE_ONLY`; app stays locked with explanation, sign-out only (`AppLockGate.test.tsx`) |
| Inactivity / background re-lock | ✅ | `lockPolicy.ts` (30 s background, 5 min idle; **a clock set backwards locks**), `useAppLockLifecycle.ts`; freeRASP `timeSpoofing` locks; tests |
| No content flash before the lock on resume | ✅ | Opaque cover from `inactive` (`AppLockGate.tsx`); keyboard dismissed on lock |
| Lock enablement can't be switched off by editing files | ✅ | Keychain item is the source of truth (`reconcileAppLock.ts`) |
| Unlock result bound to the session | ✅ | While the lock is on, the session exists only inside the protected item; cold start renders nothing until a VALID sealed session is presented (`authService.test.ts`, `AppLockGate.test.tsx`) |
| Lock is per account | ✅ | Sign-out disables the lock and deletes the secret (`authService.test.ts`) |
| Session tokens: random, hashed at rest, rotated, replay revokes all | ✅ | `localAuthRepository.ts` (+ tests, incl. concurrent resume) |
| OTP security | ✅ (local) | CSPRNG codes, scrypt-hashed, constant-time compare, 5 attempts per code (atomic), 5-min expiry, single use, 30 s cooldown, 5 codes/hour/number (`localAuthRepository.test.ts`). Backend: SMS provider, device/IP throttling, SIM-swap heuristics |
| No account enumeration at sign-in | ✅ | Identical OTP responses for known and unknown numbers; account created only after the code |
| Authorization in the data layer | ✅ | `assertCan` in seller/wishlist repositories, queries scoped to the caller's id (tests) |
| No leftover session after reinstall (incl. sealed lock item) | ✅ | `installGuard.ts` (test) |
| Server-side session management | N/A | NestJS backend (after mobile) |

## MASVS-NETWORK
| Control | Status | Evidence |
|---|---|---|
| HTTPS only in release | ✅ | `check-release-env.js` rejects non-HTTPS URLs; cleartext only in Android debug |
| Certificate pinning / signed config | ❌ | Backend phase: pin API + config hosts, sign the app-config payload (Ed25519) |

## MASVS-PLATFORM
| Control | Status | Evidence |
|---|---|---|
| Deep links allow-listed, params validated | ✅ | `navigation/linking.ts` (+ tests); product ids validated in `routes.tsx` (malformed → not found) |
| Push payloads validated; no arbitrary URL opening | ✅ | `navigation/notificationRouting.ts` (+ tests) |
| UI overlay / tapjacking awareness (Android) | ⚠️ | freeRASP reports overlays and automation; consider `blockOverlayWindows` on payment screens (Phase 6) |

## MASVS-CODE
| Control | Status | Evidence |
|---|---|---|
| Money and orders tamper-resistant | ✅ | Server-side pricing in integer paise with DB CHECKs, idempotent placement, conditional stock decrement, per-user isolation (`ordersData.test.ts`) |
| Seller data isolation | ✅ | Seller id from the session only; every query scoped; multi-seller orders split per line (`sellerRepository.test.ts`, `sellerFlow.test.tsx`) |
| User-supplied images can't carry script/HTML | ✅ | Only `https:` or bounded JPEG/PNG data URIs accepted (`productForm.test.ts`) |
| Checkout only after the integrity verdict (R5) | ✅ | `securityStore.checksFinished` from freeRASP execution-state events; fail-open only if monitoring failed to start (reported) (`purchaseFlow.test.tsx`) |
| Remote config can't widen the attack surface | ✅ | Tabs/filters limited to known ids/fields; string overrides prototype-safe; security switch can't be weakened by malformed data (`remoteConfigService.test.ts`, `stringOverrides.test.ts`) |
| All external input validated | ✅ | zod at API, storage, deep link, push, env and remote-config boundaries |
| SQL injection | ✅ | Bound parameters only (incl. filter lists); injection tests in `catalogData.test.ts`, `wishlistRepository.test.ts` |
| Dependency risk tracked | ✅ | Dependabot; `npm audit --omit=dev` in CI (only build-time advisories, documented) |
| Minimum supported version enforced | ✅ | Backend-controlled force update (`core/appUpdate`) |

## MASVS-RESILIENCE
| Control | Status | Evidence |
|---|---|---|
| Root / jailbreak detection | ✅ | freeRASP `privilegedAccess` → block (`threatPolicy.ts`, `SecurityGate.test.tsx`) |
| Hooking frameworks (Frida, Xposed…) | ✅ | `hooks` → block |
| Tampering / repackaging | ✅ | `appIntegrity` → block; Android cert hashes + iOS Team ID per env (release gate requires them) |
| Debugger / automation on release builds | ✅ | `debug`, `automation` → block in production, ignored in dev |
| Emulator, unofficial store, dev mode, VPN, etc. | ✅ (reported) | Reported to crash reporting + analytics, not blocked |
| Remote kill switch for false positives | ⚠️ | `security.blockCompromisedDevices`, default ON; **only a fresh network config can relax it** (cached config ignored). Remaining: sign/pin the config (backend) |
| Code obfuscation | ⚠️ | Android R8 on; Hermes bytecode. No commercial obfuscation |
| Generic "device not secure" message (no hints to attackers) | ✅ | `DeviceNotSecureScreen.tsx`; tested |

## MASVS-PRIVACY
| Control | Status | Evidence |
|---|---|---|
| Analytics consent | ✅ | Settings toggle → PostHog opt-out |
| Minimal data in telemetry | ✅ | Opaque user id only; threat names only |
| Third-party disclosure | ⚠️ | **freeRASP (free tier) sends threat telemetry to Talsec and a weekly report to `RASP_WATCHER_EMAIL`.** Must be in the privacy policy before release |
