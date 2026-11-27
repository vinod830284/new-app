# Troubleshooting

## Wrong environment (e.g. a Debug build reports `APP_ENV=staging`)
**Symptom:** at launch, "Invalid environment configuration: RASP_… is required in staging" on a dev build,
or the app talks to the wrong backend.

**Cause:** on iOS, react-native-config reads the **machine-wide** `/tmp/envfile` *before* this project's
`ENVFILE` mapping. Other React Native projects on the same Mac write that file from their Xcode scheme
pre-actions (`echo ".env.staging" > /tmp/envfile`). Their last value then leaks into BrandApp builds.
(This was observed on 2026-11-18: another project's staging scheme made a BrandApp Debug build compile
`.env.staging`.)

**Protection in this repo:**
1. The **BrandApp scheme pre-action** runs `scripts/ios-env.sh select`, which writes the correct file
   (`$ENVFILE`, else Debug → `.env.development`, Release → `.env.production`) before every build.
2. The app-target build phase **"Verify react-native-config environment"** (`scripts/ios-env.sh verify`)
   fails the build if the generated config's `APP_ENV` doesn't match, with the cause in the error.
3. At runtime, staging/production builds refuse to start without their RASP identifiers.

**If you hit it anyway** (e.g. you built with a different scheme): build again with the BrandApp scheme, or run
`echo .env.development > /tmp/envfile` and rebuild. Android is not affected (Gradle maps flavors to env files).

## Port 8081 already in use
Another project's Metro may be running. Start this project's Metro on another port
(`npx react-native start --port 8082`) and point the simulator app at it
(`xcrun simctl spawn booted defaults write com.dummybrand.app.dev RCT_jsLocation "localhost:8082"`).
Remove the override afterwards with `defaults delete … RCT_jsLocation`.

## Maestro on iOS (found in Phase 5)
| Symptom | Cause | Fix |
|---|---|---|
| Tap on `login-submit` "completes" but nothing happens | iOS's password-autofill bar appears and swallows the tap | Submit with `pressKey: Enter` (the password field's Go key) |
| `hideKeyboard` sends the app to the home screen | Maestro's iOS implementation | Don't use it; submit with Enter or tap a non-input element |
| Elements "not visible" right after sign-in | iOS "Save Password?" sheet covers the app (it can appear late) | Optional `tapOn: Not Now` after sign-in and before the next navigation |
| `back` does nothing | Android-only command | Use a deep link (`openLink`) or the header back button |
| Tap lands on the tab bar | `scrollUntilVisible` stops when the element is partly visible | `centerElement: true` |
| App aborts with `-[__NSArrayM isHidden]: unrecognized selector` while Maestro reads the screen | A native view-tree corruption (was freeRASP's iOS capture blocking) | Fixed: capture blocking is Android-only. If it returns, check `~/Library/Logs/DiagnosticReports/BrandApp-*.ips` and the simulator log |
| Screenshot from Maestro is all black | Capture protection (Android) blanks captures | Expected on protected screens; use `xcrun simctl io booted screenshot` on iOS |
| Element "visible" but the tap does nothing | It is scrolled under the opaque `AppHeader`; Maestro still counts it as visible | Put primary actions near the top, or scroll it further into view |
| Yellow "Open debugger to view warnings" toast covers bottom buttons in dev | Any `console.warn` (e.g. config server unreachable) | Fix the warning. If the config moved, **restart `npm run mock:config`** |
| Tap on a drawer footer button ignored | (Fixed) content scrolled under the footer won hit-testing | Keep `Drawer`'s clipped scroll area |
| Maestro can't type into a form field below the keyboard | The tap lands on the keyboard | Chain fields with Return (`returnKeyType="next"` + `onSubmitEditing`) and type with `pressKey: Enter`; submit with the number pad's `Done` |
| `navigate('App', …)` from a pushed screen stays on it | React Navigation 7: `navigate` no longer goes back | `popTo('App', { screen })` |
| Android release build fails at `createBundle…SentryUpload` ("organization ID or slug is required") | Local machine has no Sentry credentials; the upload step needs them | `npm run android:release:local` (sets `SENTRY_DISABLE_AUTO_UPLOAD=true`). CI uploads with `SENTRY_AUTH_TOKEN` |
