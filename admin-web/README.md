# BrandApp admin web

Small admin panel for **seller approval** (approve / reject / suspend / reinstate, with a note). Vite +
React 19 + TypeScript. Talks to `../backend` (`/v1/admin/*`, proxied in dev and preview).

```bash
npm install
npm run dev        # http://localhost:5174  (needs the API on :3100: cd ../backend && npm run dev)
npm test           # vitest + Testing Library (API mocked)
npm run build      # typecheck + production bundle in dist/
```
Local login: `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `../backend/.env`.

Security: the admin token is kept in memory only (a reload signs out), never in localStorage; admin
tokens are rejected on user routes and user tokens on admin routes (tested in the backend). Production:
separate admin host, SSO + MFA, httpOnly cookie session, IP allow-list.

Node 20 note: test tools are pinned to Node-20-compatible versions (vitest 4.1, jsdom 27); `.npmrc` sets
`legacy-peer-deps` because of an npm resolver bug with vitest's optional peers.
