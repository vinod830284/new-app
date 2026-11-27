# Phase 3: Preferences and localisation engine

**Status:** ✅ Done (2026-11-18). One on-device check is pending: see Verification.

## 1. Goal
Language, currency, time zone, date/time formats, first day of week, clothing size system and measurement
units as user preferences, with defaults from the device and the backend profile later. Translations for
every user-facing string.

**Done when:** no screen formats dates, money or sizes itself. Enforced by lint, not by convention.

## 2. What was built
| Deliverable | Files |
|---|---|
| Preferences model (validated, versioned) + device defaults | `src/core/preferences/preferences.schema.ts`, `deviceDefaults.ts` |
| Persisted store; corrupt fields reset one by one; `replace()` for the future backend profile | `src/core/preferences/preferencesStore.ts` |
| Formatting engine (money, number, date, time, date-time, size, length) + `useFormatters()` | `src/core/format/formatters.ts`, `useFormatters.ts` |
| Size charts (alpha, women's dress, waist) with fallback | `src/core/format/sizeCharts.ts` |
| i18next with typed keys; English translations for every string | `src/core/i18n/i18n.ts`, `i18next.d.ts`, `locales/en.json` |
| All screens, gates, errors and validation moved to translation keys | Login, Home, Settings, lock, update, security, error and loading states |
| Text-free shared UI (`ErrorState`, `LoadingState`, new `ChoiceChips`) | `src/shared/ui/*` |
| "Language & region" settings with live preview | `src/features/settings/components/RegionalSettings.tsx`, `SettingsSection.tsx` |
| Lint rules: no hard-coded UI text; no `Intl` / `toLocale*` outside `core/format` | `.eslintrc.js` |
| Renamed the analytics-consent store to avoid confusion | `features/settings/model/privacyStore.ts` |
| Removed a leftover USD price formatter | `shared/utils/format.ts` (deleted) |
| Developer guide | `docs/DEVELOPER_GUIDE.md` |

## 3. How it works
```
device (react-native-localize) ─► defaultPreferences() ─► preferencesStore (MMKV, validated on load)
                                                              │                    ▲
                                                              │                    └─ backend profile (later): replace()
                                                              ▼
                     useFormatters() = createFormatters(resolvePreferences(prefs, device))
                                                              │   'device' time zone / 12-24 h resolved live
                     screens: format.money / date / time / size / length
i18n: preferences.language ─► i18next.changeLanguage ─► t('key') everywhere
```
**Storage conventions**: money in integer minor units + currency; instants as UTC ISO strings (shown in
the user's zone, where the calendar *day* can differ); sizes as one canonical Indian code; lengths in cm.

## 4. Decisions
| Decision | Why | Rejected |
|---|---|---|
| Platform `Intl` + our own wrapper | No extra dependency; correct Indian grouping (₹1,23,456.50); formatters cached | date-fns/moment (bundle size, still need wrapping) |
| `'device'` sentinel for time zone and 12/24 h | Follows the phone when travelling, unless the user picks explicitly | Copying the device value once (goes stale) |
| Validation returns translation **keys** | Language changes re-render correctly; logic stays testable | English sentences in logic |
| Shared UI components take text, not keys | `shared/` stays app-agnostic | i18n inside `shared/` |
| Size conversion via reference charts + fallback | Sizing isn't standardised; sellers will attach their own charts (Phase 7) | Pretending conversion is exact |
| Settings uses chips, not nested pickers | All options visible, accessible as radio groups; no new navigation | A separate picker screen per option |

## 5. Security review
No new attack surface beyond input validation: stored and backend-supplied preferences are Zod-validated
(unknown time zones rejected). No separate audit was run for this phase.

## 6. Verification
| Check | Result |
|---|---|
| `npm run validate` | ✔ 216/216 tests, 34 suites; coverage: `core/format` 95%, `core/preferences` 96% (gates 90% / 85%) |
| Lint enforcement | ✔ zero hard-coded UI strings and zero ad-hoc `Intl` remain (the rules found 43 strings + a template string they initially missed; the rule was extended) |
| Format tests (Node ICU) | ✔ `₹1,23,456.50`; 20:30 UTC on 9 Mar → 10/03/2026 in India, 09/03/2026 in London; all 4 date patterns; 12/24 h; dress 10 → US 6 / EU 38; 96 cm → 37.8 in |
| `npm run bundle:check`, `format:check` | ✔ |
| Android `assembleStagingRelease` | ✔ (react-native-localize native module) |
| iOS `pod install` + simulator build | ✔ (`RNLocalize` linked, environment guard OK) |
| **Hermes on device** (₹ grouping, time zone, 12 h output) | ⏳ **Pending.** The deep link to Settings needs one tap on iOS's "Open in…" confirmation. Tests run on Node's ICU; Hermes uses the OS formatters, so check the preview line on device |

## 7. Known gaps and follow-ups
- Only English for now; adding a language = a JSON file plus two list entries (`DEVELOPER_GUIDE.md` §5.12).
- First day of week is stored and used by future date pickers; nothing displays it yet.
- Currency choice is INR only; multi-currency needs exchange rates from the backend (Phase 9).
- Preferences sync with the backend profile: Phase 9 (`replace()` is ready and validates input).
- Right-to-left languages: not needed yet; `react-native-localize` exposes `isRTL` when it is.

## 8. How to extend
- New string: add the key to `locales/en.json`, then `t('…')`.
- New preference: add it to `preferencesSchema` + `defaultPreferences` + a chip row + tests.
  Existing users get the default automatically (sanitising fills missing fields).
- New formatter: add it to `formatters.ts` (the only module allowed to use `Intl`) and expose it via `Formatters`.
