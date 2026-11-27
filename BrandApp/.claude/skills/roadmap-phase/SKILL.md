---
name: roadmap-phase
description: Plan and implement the next (or a named) phase from docs/ROADMAP.md for BrandApp, end to end, with verification and doc updates. Use when the user says "start phase N", "next phase", or "continue the roadmap".
---

# Implementing a roadmap phase

## 1. Load context (cheaply)
- `docs/PROJECT_CONTEXT.md` FIRST: decisions, preferences, status and environment gotchas from earlier chats.
- `docs/ROADMAP.md`: product decisions, the phase's goal and its **Done when** criteria.
- `docs/CODEMAP.md`: locate affected files. Don't explore the tree beyond that.
- `docs/PRODUCTION_READINESS.md`: only the rows this phase affects.

## 2. Plan (show the user before large changes)
- List the deliverables, new dependencies (with a one-line reason each), files to add/change, and the tests that
  prove the **Done when** criteria.
- New native dependency? Check it is maintained and supports the New Architecture and RN 0.88; read its README and
  types in `node_modules` after installing, never from memory.
- Ask the user only about genuine product decisions not already recorded in ROADMAP.md.

## 3. Implement in small, verifiable steps
- Follow the `new-feature` skill for feature work and AGENTS.md non-negotiables.
- Security-relevant work (storage, crypto, auth, permissions, links): delegate a review to the
  `security-auditor` subagent before finishing.
- Keep the app working after each step; run the touched tests as you go.

## 4. Verify
Run the `verify` skill ladder. Include native builds if native code, dependencies or config changed.
Optionally delegate a final diff review to `code-reviewer`.

## 5. Close the phase
- **Write `docs/phases/NN-<slug>.md`** using the template in `docs/phases/README.md` (goal, what was built, how
  it works, decisions, security review, verification with real results, gaps, how to extend), and add it to
  the index table. A phase is not done without its document.
- **Update `docs/DEVELOPER_GUIDE.md`**: add or extend the concept sections (what/why/how/where/learn), the
  learning path and recipes for anything new, and bump the "Covers Phases …" line.
- `docs/PROJECT_CONTEXT.md`: update §3 decisions, §4 status, §5 new gotchas, §7 session log.
- `docs/ROADMAP.md`: mark the phase ✅, set the next phase to ⏳, and record any new decisions with the date.
- `docs/PRODUCTION_READINESS.md`: update affected rows with evidence paths; record gaps honestly.
- `npm run codemap`.
- Report to the user: what was built, what was verified (commands and results), known gaps, and the next phase.
