# ADR 0004 — No OTA updates; backend-controlled force update + kill switches instead

**Status:** Accepted

**Context.** CodePush has been retired; self-hosted OTA adds a release channel that must be secured and
version-matched against native binaries.

**Decision.** Ship fixes as store releases. Mitigate slow store adoption with (1) a backend-controlled
minimum supported version (force update) and (2) remote kill switches/feature flags.

**Consequences.** Critical JS fixes take store-review time; kill switches cover the gap. Revisit if release
cadence requires OTA (options: Expo Updates in bare RN, or a self-hosted solution).
