# ADR 0001 — React Native CLI (bare) instead of Expo

**Status:** Accepted

**Context.** The team requires direct ownership of native projects (custom Gradle flavors, Xcode
build phases, native SDKs that ship config files) and does not want a hosted build service dependency.

**Decision.** Use the React Native Community CLI template with the New Architecture and Hermes (defaults
in RN 0.88). Native folders are committed and reviewed like source code.

**Consequences.** No Expo Updates / EAS: OTA updates are out of scope (see ADR 0004). Native upgrades
follow the React Native Upgrade Helper. Native config (flavors, schemes, Sentry phases) is our responsibility.
