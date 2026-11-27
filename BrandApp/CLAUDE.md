@AGENTS.md

## Start of every session (mandatory)
**Read `docs/PROJECT_CONTEXT.md` first.** It is the memory of earlier chats: decisions and why, the
user's preferences, current phase, environment gotchas (Metro port 8082, shared simulator, never touch
port 8081) and open questions. Update it when a decision is made and at the end of every phase.

## Claude Code: skills and subagents
Use these instead of re-deriving the workflow each time.

| Need | Use | Model |
|---|---|---|
| Implement a roadmap phase end to end | skill `roadmap-phase` | main |
| "Where is X / how does Y work?" | subagent `explorer` (read-only, short answers) | haiku |
| Mobile feature / screen / repository | skill `new-feature`, or subagent `feature-builder` | sonnet |
| Backend endpoint / module (`../backend`) | subagent `backend-builder` | sonnet |
| Admin web screen (`../admin-web`) | subagent `web-builder` | sonnet |
| Run checks, report only failures | subagent `verifier` | haiku |
| Update phase docs / context / roadmap after work | subagent `doc-keeper` | haiku |
| Full verification ladder incl. native builds | skill `verify` | main |
| Change the brand | skill `rebrand` | main |
| Review a change before calling it done | subagent `code-reviewer` (read-only) | sonnet |
| Security review (auth, storage, crypto, links, permissions) | subagent `security-auditor` (read-only) | inherit |

Token hygiene (the main conversation is the expensive one): send lookups to `explorer`, long command
output to `verifier`, doc updates to `doc-keeper`; independent modules to builders in parallel.
Also: start from `docs/CODEMAP.md`, read files with offsets when they are long, delegate broad
reviews to subagents (their file reads stay out of the main context), and don't re-run the full suite
when one test file covers the change. Run `npm run validate` once at the end.
