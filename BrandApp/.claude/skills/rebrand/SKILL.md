---
name: rebrand
description: Change BrandApp's brand (name, ids, URL scheme, host, colours, emails, store links) via the single brand.config.json file and sync native projects. Use when the user wants to rename the app or change brand details.
---

# Rebrand

1. Edit **only** `brand.config.json`. The schema is in `src/core/config/brand.ts` (`brandSchema`).
2. ⚠️ Before changing `applicationId` or `urlScheme`: if the app was ever released to a store, **stop and warn
   the user**. Stores treat a new id as a different app, and existing deep links break.
3. `npm run brand:apply` syncs iOS (bundle id / display name / URL scheme per build configuration).
   Android and JS read the file directly.
4. `npm run brand:check` fails if any file in `src/` hard-codes brand values or iOS is out of sync.
5. Mock backend store URLs in `mock-server/app-config.json` are backend data; update them if the store ids changed.
6. Run the `verify` skill, including both native builds (identifiers changed).
7. Universal/App Links: the new web host needs `apple-app-site-association` and `assetlinks.json`.
