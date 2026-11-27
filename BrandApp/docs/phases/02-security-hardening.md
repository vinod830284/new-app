# Phase 2: Security hardening

**Status:** ✅ Done (2026-11-18)

## 1. Goal
Runtime integrity (root/jailbreak/hooking/tamper/debugger detection), screenshot and recording
protection on sensitive screens, app-switcher privacy, inactivity auto-lock and biometric unlock.

**Done when:** an OWASP MASVS checklist exists with evidence → [`docs/security/MASVS.md`](../security/MASVS.md).

## 2. What was built
| Deliverable | Files |
|---|---|
| Threat → response policy (block / report), dev exemptions, remote kill switch | `src/core/security/threatPolicy.ts`, `useIntegrityStatus.ts` |
| freeRASP facade (only file that knows the vendor) | `src/core/security/integrity.ts`, `securityStore.ts` |
| "Device not secure" blocking screen + gate | `src/core/security/DeviceNotSecureScreen.tsx`, `src/app/SecurityGate.tsx` |
| Screenshot / recording protection (ref-counted) | `src/core/security/screenProtection.ts`; used by `LoginScreen` |
| App-switcher privacy | iOS `ios/BrandApp/SceneDelegate.swift`; Android `MainActivity.kt` (API 33+) + session-wide `FLAG_SECURE` below API 33 while the lock is on |
| App lock: timing policy, Keychain-bound secret, store, lifecycle, lock screen | `src/core/security/appLock/*` |
| Lock gate with a privacy cover from "inactive" | `src/app/AppLockGate.tsx` |
| Keychain item is the source of truth for "lock enabled" | `src/core/security/appLock/reconcileAppLock.ts` (run in `app/localData.ts`) |
| Settings toggle | `src/features/settings/hooks/useAppLockSetting.ts`, `SettingsScreen.tsx` |
| Sign-out removes the lock (account-level) | `src/features/auth/model/authService.ts` |
| Config: RASP identifiers per environment, release gate, runtime rule | `src/core/config/env.ts`, `.env.*`, `scripts/check-release-env.js` |
| Android 14/15 screen-capture detection permissions | `AndroidManifest.xml` |
| MASVS checklist | `docs/security/MASVS.md` |

## 3. How it works
```
Startup:  bootstrap → startIntegrityMonitoring (freeRASP listeners → handleThreat)
          DatabaseGate → reconcileAppLock (Keychain item exists → enabled + locked)
Gates:    SecurityGate (compromised? → DeviceNotSecureScreen, no bypass)
            → AppUpdateGate → DatabaseGate → AppLockGate (cover / lock overlay) → navigator

App lock: AppState inactive/background → opaque cover (+ record background time)
          AppState active → shouldLock(now, backgroundedAt, lastInteractionAt)?
                              lock (overlay, keyboard dismissed) : remove cover
          every 15 s while active → idle ≥ 5 min? lock
          unlock = read Keychain/Keystore secret (BIOMETRY_CURRENT_SET_OR_DEVICE_PASSCODE,
                   WHEN_PASSCODE_SET_THIS_DEVICE_ONLY) → unlocked | cancelled | failed | invalidated
```
**Threat policy:** block = root/jailbreak, hooks, tampered app, and a debugger or automation on a
production build. Everything else (emulator, VPN, unofficial store, screenshot, …) is reported only. Dev
builds ignore developer-environment threats but never root or hooks.

## 4. Decisions
| Decision | Why | Rejected |
|---|---|---|
| freeRASP (Talsec) behind our own facade | Broad, maintained coverage on both platforms; one native dependency also covers screen-capture blocking | jail-monkey (root check only), custom checks |
| Unlock = Keychain secret, not a boolean prompt | The OS releases the secret only after real authentication | `LocalAuthentication` / prompt-only libraries |
| `BIOMETRY_CURRENT_SET_OR_DEVICE_PASSCODE` | A newly enrolled finger can't unlock (iOS); passcode fallback avoids lock-outs | `BIOMETRY_ANY` (attacker-enrolled biometrics work) |
| Lock timing: 30 s background, 5 min idle | Banking-style defaults; one constant set (`APP_LOCK_POLICY`), UI text derived from it | Hard-coded copy |
| Native iOS cover in `SceneDelegate` | A JS overlay can miss the snapshot | JS-only cover |
| Generic "device not secure" copy | Naming the failed check helps attackers | Specific reasons |
| Kill switch default ON; only a fresh network config can relax it | Losing config must never weaken protection; cached files can be edited on rooted devices | Trusting the cache |
| Missing RASP values fail at launch in staging/prod | A misconfigured build would otherwise block every user silently | Fail open |
| DB-key Keychain accessibility stays `WHEN_UNLOCKED_THIS_DEVICE_ONLY` (Phase 1 follow-up) | No background sync planned | `AFTER_FIRST_UNLOCK…` |

## 5. Security review
Independent read-only audit, verdict **FAIL** with two cheap-to-fix bypasses. Both are fixed, with regression tests:

| Finding | Severity | Outcome |
|---|---|---|
| **V1** Setting the clock back defeated re-locking (negative elapsed times) | Medium | ✅ A clock moving backwards locks; freeRASP `timeSpoofing` locks immediately |
| **V2** Cached remote config (plain MMKV file) could switch off root blocking | Low–Medium | ✅ Only a fresh network config can relax blocking. **Remaining:** sign/pin the config (backend) |
| R2 Content visible for a frame on resume before the lock | Risk | ✅ Opaque cover from `inactive` |
| R3 Focused keyboard kept typing under the lock | Risk | ✅ `Keyboard.dismiss()` on lock |
| R4 `enabled` flag in plain MMKV | Risk | ✅ Keychain item decides at startup |
| R6 Release without RASP ids → every user blocked | Risk | ✅ Runtime env rule + gate rejects the debug-keystore hash |
| R8 Android < 13 recents thumbnail | Risk | ✅ Session-wide `FLAG_SECURE` while the lock is on |
| P3 Android 14+ screenshot events never fired | Hardening | ✅ `DETECT_SCREEN_CAPTURE` / `DETECT_SCREEN_RECORDING` |
| R1 JS checks only that a value came back (a hooked bridge could fake it); Android key accepts auth from the last 5 s and isn't invalidated on new fingerprints | Risk | ⏭ **Phase 4**: wrap the refresh token with the lock secret, so a fake unlock yields nothing. Code comment corrected (it overstated the guarantee) |
| R5 freeRASP fails open; checks are asynchronous | Risk | Partially: start failures reported as errors. ⏭ **Phase 6**: gate checkout on `criticalChecksFinished` |
| R7 Only Login uses capture protection | Risk | ⏭ Phases 4–7: profile, address, orders, checkout, seller payout |
| R9 Threat events in Sentry link to the user id; freeRASP telemetry to Talsec | Privacy | ⏭ Before release: privacy policy, Play Data Safety, App Privacy |
| Overlay inside the React tree (modals/alerts could appear above it) | Risk | Rule recorded: no sensitive modals; consider a native lock window (Phase 8) |

## 6. Verification
| Check | Result |
|---|---|
| `npm run validate` | ✔ 180/180 tests, 30 suites; `core/security` coverage 94% (gate 85%) |
| `npm run format:check`, `npm run bundle:check` | ✔ |
| Android `assembleStagingRelease` | ✔ (freeRASP AARs from Talsec Maven, `MainActivity` changes) |
| iOS `pod install` + Debug simulator build | ✔ (`freerasp-react-native 6.0.0`, `SceneDelegate` cover) |
| **On simulator: app runs with freeRASP active** | ✔ the "simulator" signal is ignored in dev builds, not blocked |
| **On simulator: app-switcher snapshot** | ✔ both snapshots iOS saved (light and dark) are blank; no app content |
| Release gate with the debug-keystore hash | ✔ rejected; a real hash passes |
| Screenshot blocking | ⚠️ Not verifiable on the simulator (`simctl screenshot` bypasses iOS capture APIs). **Verify on a physical iPhone and Android phone in Phase 8** |
| Biometric prompt end-to-end | ⚠️ Logic unit-tested with a mocked Keychain; **verify on physical devices in Phase 8** (Face ID on the simulator needs manual enrolment) |

Bugs found during verification and fixed:
- An "invalidated" lock signed the user out before they could read why (now it stays locked and explains).
- A text replacement duplicated Kotlin imports, caught by the Android build.
- **Wrong environment compiled on iOS.** The new runtime rule (RASP ids required in staging/prod)
  crashed a *Debug* build that reported `APP_ENV=staging`. Root cause: react-native-config prefers the
  machine-wide `/tmp/envfile`, which another project's Xcode scheme had set to `.env.staging`. Fixed for good:
  the BrandApp scheme pre-action selects the right file, and a build phase fails on any mismatch
  (`scripts/ios-env.sh`, `docs/TROUBLESHOOTING.md`). Verified: the guard rejects the broken config, a rebuild
  selects `.env.development`, and the verify step passes.

## 7. Known gaps and follow-ups
- **Phase 4:** bind the session refresh token to the app-lock secret (R1); add capture protection to account screens.
- **Phase 6:** gate checkout on freeRASP critical checks; `blockOverlayWindows` on payment screens.
- **Backend:** signed remote config (Ed25519) and certificate pinning; per-threat kill switches with expiry.
- **Phase 8:** physical-device verification of screenshot blocking, biometric unlock and freeRASP release
  behaviour; consider a native lock window.
- **Before release:** fill `RASP_*` values in GitHub Environments (the staging/prod app refuses to start
  without them); privacy disclosures for freeRASP and Sentry.

## 8. How to extend
- Sensitive screen: call `useScreenCaptureProtection()` at the top of the screen component.
- Change a threat's response: edit `THREAT_POLICY` and update `threatPolicy.test.ts`.
- Change lock timing: edit `APP_LOCK_POLICY` (UI copy follows automatically) and update `lockPolicy.test.ts`.
- Never render sensitive content in a modal, `Alert` or native-stack modal (it would show above the lock).
