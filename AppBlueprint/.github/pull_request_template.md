## What & why

## How it was tested
- [ ] Unit/component tests added or updated
- [ ] Ran on iOS and Android (dev flavor)

## Production checklist
- [ ] No secrets, tokens or PII logged or sent to analytics (new events added to `src/core/analytics/events.ts`)
- [ ] New API responses validated with a zod schema; DTOs mapped to domain types
- [ ] Loading, empty, error and offline states handled
- [ ] Feature can be disabled remotely if risky (feature flag / kill switch)
- [ ] Docs/ADR updated if an architectural decision changed
