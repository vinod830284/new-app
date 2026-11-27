# App config: `GET /v1/app-config`

One response drives the app's look, copy, navigation and listing, plus update rules and remote
switches. Unauthenticated, cacheable (the app caches the last good response and refreshes on
foreground). **Exact example:** [`config/app-config.json`](../../config/app-config.json).

## Rules the backend can rely on
- `schemaVersion` must be `2`; `update` is required. Every other section is optional: a missing
  or invalid section falls back to the app's bundled copy of that section (one bad field never
  breaks the app).
- Lists are validated **item by item**: unknown tab ids or filter types are dropped, so a newer
  backend can send items an older app doesn't know.
- The config can only choose among things the app has: tab ids map to a fixed screen registry,
  filter `field`s to fixed query parameters. It cannot create screens, routes or run code.
- `security.blockCompromisedDevices` can never be switched off by a malformed value.

## Sections
| Section | Purpose | Notes |
|---|---|---|
| `update` | Force/soft update per platform | `minimumVersion` > installed version → blocking update screen |
| `features` | Hidden capabilities (`authGoogle`, `authApple`) | |
| `killSwitches` | Disable `checkout`, `sellerOnboarding` without a release | |
| `security` | `blockCompromisedDevices` | Only a fresh network response can relax it |
| `theme.light` / `theme.dark` | All semantic colours (`#RRGGBB` / `#RRGGBBAA`) | Full colour schemes |
| `strings` | `{ "<lang>": { "<translation.key>": "text" } }` | Overrides bundled text; `{{var}}` interpolation works; new keys allowed (used by labels the config references) |
| `splash.minDurationMs` | Minimum splash time | 0–5000 |
| `auth.countries` | Country choices for phone sign-in (`iso`, `dialCode`, `nationalNumberLength`, `name`) | The first is the default |
| `navigation.buyerTabs` / `sellerTabs` | Ordered tabs: `id` (`shop`, `wishlist`, `account`, `sellerDashboard`), `labelKey`, `icon` (`home`, `heart`, `user`, `grid`, `search`, `bag`), optional `permission` | A tab with `permission` exists only if the user's `permissions` contain it. `account` is always present |
| `listing` | `layout` (`grid`/`list`), `columns` (1–3), `pageSize`, `sortOptions`, `filters`, `colourSwatches` | |

### Filter definitions (`listing.filters`)
| `type` | `field` | Renders | Options come from |
|---|---|---|---|
| `multi` | `sizes`, `colours`, `brands` | multi-select chips | facets |
| `swatch` | `colours` | colour circles (`colourSwatches`) | facets |
| `buckets` | `price` | single-select price ranges (`buckets[]`: `id`, `minMinor`, `maxMinor`, inclusive, in paise) | the definition |

Order in the array = order in the filter drawer. Labels: `labelKey` (bundled text or a `strings` override).
