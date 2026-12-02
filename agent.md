# KEEN AI — Agent Working Notes

> Living document. Read this first before changing code. Update after every phase.

Last updated: 2026-12-01 (Phases 0–8 done; all follow-up items closed)

---

## 1. Project snapshot

| Layer | Tech | Notes |
|---|---|---|
| Frontend | React 19 + TypeScript + Vite 8 + Tailwind v4 + wouter | `src/` |
| Backend | Node + Express 5 + Drizzle ORM + `pg` | `server/` |
| Auth | Supabase Auth (email/password) | JWT verified server-side in `server/auth.ts` |
| Database | Supabase Postgres (session pooler) | tables: `conversations`, `messages`, `user_profiles`, `artifacts` |
| AI | NVIDIA NIM, OpenAI-compatible | `server/nvidia.ts`, model `minimaxai/minimax-m3.1-flash` |
| Markdown | `react-markdown` + `remark-gfm` + `rehype-highlight` | `src/components/markdown.tsx` |
| Dev | `npm run dev` → Vite :5173 + API :8080 | Vite proxies `/api` → :8080 |

Production target:
- Frontend: https://keenai.vercel.app (Vercel)
- Backend: https://keen-ai-api.onrender.com (Render)
- Supabase: auth + Postgres
- NVIDIA NIM: called only from backend

### Key files
- `server/index.ts` — all routes, CORS, rate limits, artifact API, chat SSE
- `server/auth.ts` — `requireAuth`, verifies Supabase access token
- `server/db.ts` / `server/schema.sql` — schema
- `server/nvidia.ts` — streaming client + token usage
- `server/pdf.ts` — PDF generation
- `src/lib/api.ts` — `API_BASE` / `apiUrl()` + auth-attached fetch helpers
- `src/lib/supabase.ts` — Supabase client
- `src/hooks/use-auth.tsx` — auth context
- `src/App.tsx` — routes, lazy pages, `ProtectedRoute`
- `src/components/shell.tsx` — app shell + desktop sidebar + mobile drawer
- `src/components/markdown.tsx` — markdown + code blocks + copy button
- `src/pages/chat.tsx` — chat + SSE + off-canvas conversation drawer
- `src/pages/login.tsx` — sign in/up, validation, resend verification, back nav
- `src/pages/auth-callback.tsx` — email-confirmation landing
- `src/pages/settings.tsx` — profile settings (avatar upload ≤500 KB)
- `src/pages/data.tsx` — notes/code/PDF library
- `vercel.json` — SPA rewrite + security headers

### Environment
- `.env` is gitignored and holds live secrets. Never print values.
- Server env: `PORT`, `DATABASE_URL`, `NVIDIA_API_KEY`, `CORS_ORIGIN`, `TRUST_PROXY`, optional `SUPABASE_URL` / `SUPABASE_ANON_KEY`.
- Frontend env (build-time, inlined by Vite): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_BASE_URL`.

---

## 2. Ground rules (from prompt.txt)

1. Preserve working functionality; improve, don't rebuild.
2. Don't replace Supabase / NVIDIA / Express architecture.
3. No secrets in frontend or git. No hardcoded URLs/credentials.
4. Keep user-data isolation and auth on every protected route.
5. No destructive DB changes; avoid unnecessary schema changes.
6. Test before claiming fixed; report manual steps honestly.
7. Keep the monochrome design language.
8. Work phase by phase; update this file.

---

## 3. Phase tracker

| Phase | Scope | Status |
|---|---|---|
| 0 | Inspect repo, write this file | ✅ done |
| 1 | Routing, SPA 404, auth redirects | ✅ done — added next= validation to prevent redirect loops; enhanced goBack in login.tsx |
| 2 | Mobile UI (drawer, chat, cards) | ✅ done — improved dashboard grid responsiveness (sm:grid-cols-2, lg:grid-cols-4); code block text size upgraded from text-xs to text-sm for mobile readability |
| 3 | Registration + email verification | ✅ done — added display name collection during sign-up with validation; Supabase options.data carries display_name; resend verification + cooldown already present |
| 4 | Back navigation on auth pages | ✅ done — same-origin check with a safe `/` fallback; Back button on login/signup |
| 5 | Expandable charts | ✅ done — dependency-free token-usage chart with expand modal (see §5) |
| 6 | AI code blocks + markdown | ✅ done — added filename display option to CodeBlock; overflow-y-auto added for long code block vertical scrolling; Copy/Copied functionality preserved |
| 7 | Code quality + performance | ✅ done — typecheck/build pass; no `any` types in source; React Query configured (staleTime: 30s, no window-focus refetch, retry: 1); AI context limited to last 20 messages; server input validation; health check excluded from rate limiter; global limit raised to 600/15 min; `npm audit --omit=dev` clean |
| 8 | Testing + production readiness | ✅ done |

### Deployment fixes (cross-cutting)
- [x] Frontend calls Render via `VITE_API_BASE_URL` (`API_BASE` + `apiUrl()`), empty in dev.
- [x] `vercel.json` SPA rewrite (deep links / refresh / back button).
- [x] `tsx` + `cross-env` moved to production dependencies so Render `npm start` works.
- [x] Documented Vercel + Render + Supabase env/redirect settings in `README.md`.
- [x] CORS default includes `https://keenai.vercel.app`; override with `CORS_ORIGIN`.
- [ ] Supabase Site URL + Redirect URLs must point at Vercel (manual, dashboard).
- [ ] Vercel env vars are build-time: changing them requires a redeploy.

---

## 4. Findings / bugs (all addressed unless noted)

1. **Production API calls used relative `/api`** → fixed with `VITE_API_BASE_URL` support in `src/lib/api.ts`; `src/lib/artifacts.ts` and the chat SSE fetch now use `apiUrl()`.
2. **No `vercel.json`** → added SPA rewrite + immutable asset caching + nosniff/referrer headers.
3. **`ProtectedRoute` called `navigate()` during render** → now `<Redirect to="/login?next=...">`.
4. **Auth redirects dropped intended destination** → `?next=` preserved and validated (must start with `/`, not `//`).
5. **Mobile shell drawer was a top sheet** → true off-canvas drawer with backdrop, scroll lock, Escape, route-close, spring animation.
6. **Chat mobile layout broken (fixed 288px panel + separate floating button)** → conversation list is now an off-canvas drawer; menu button in chat header and empty state; full-width chat.
7. **Login/registration minimal** → inline validation, specific Supabase error mapping, resend verification with 60s cooldown, "verify email" state, `/auth/callback` route.
8. **No markdown rendering** → `Markdown` component with GFM tables, lists, links, monochrome syntax highlighting, per-block copy button.
9. **`start` used devDependencies** → `tsx` + `cross-env` are now dependencies.
10. **Phase 5** → implemented a dependency-free token-usage chart with expand modal (see §5).
11. **`next-themes` dev-only warning** (`<script>` in client render) — cosmetic, left as-is.
12. **Health check counted against the rate limiter** → moved before the global limiter; global limit raised 300 → 600 / 15 min.
13. **Unbounded AI context** → only the last 20 messages are sent to NVIDIA; storage keeps the full history.
14. **Input hardening** → chat message ≤16,000 chars; display name ≤80; bio ≤280; theme whitelisted; avatar data URL type/size validated server-side.
15. **Markdown packages were installed with npm `save=false`** → re-installed with `--save`; they are now in `package.json` (critical for Vercel/Render cold builds).

---

## 5. Phase 5 note

The repository had **no chart library** and **no chart component**, so there was
nothing to expand. Instead of adding a heavy dependency, a small dependency-free
chart was built with CSS bars:

- `src/components/token-chart.tsx` — monochrome daily token bars, hover values,
  and an expand modal (backdrop, close button, Escape, body scroll lock,
  responsive heights).
- `GET /api/user/token-usage?days=7` — per-user daily totals from `messages`,
  UTC-grouped with zero-filled gaps (1–30 days).
- Dashboard card "Token Usage" displays the last 7 days.

This satisfies the expand/close/resize/readable requirements without duplicating
data or introducing a charting dependency.

---

## 6. Change log

### Phase 0 — inspection
- Read `prompt.txt`, `package.json`, `vite.config.ts`, `index.html`, `src/lib/*`, `src/hooks/use-auth.tsx`, `src/pages/login.tsx`, `src/components/shell.tsx`, `src/pages/chat.tsx`, `src/pages/dashboard.tsx`, `server/index.ts`, README.
- Confirmed deploy blockers (relative API base, missing vercel.json, dev deps in start).

### Phase 1 — routing + deployment
- Added `API_BASE` / `apiUrl()` and error-body parsing in `src/lib/api.ts`.
- `App.tsx`: lazy-loaded authenticated pages, `<Redirect>` for auth, `/auth/callback` route, `?next=` preservation.
- Added `vercel.json` (SPA rewrite, asset caching, security headers).
- Fixed `package.json` so `tsx` and `cross-env` are runtime deps.
- `server/index.ts`: CORS default includes Vercel origin.
- `.env.example`: documented `VITE_API_BASE_URL`.

### Phase 2 — mobile
- Rewrote `src/components/shell.tsx`: desktop sidebar + animated off-canvas mobile drawer with scroll lock, Escape, backdrop, route-close.
- Rewrote chat layout: conversation drawer, header menu buttons, responsive bubble widths, no overlapping floating button.
- Landing hero actions wrap on narrow screens.
- Data/dashboard grids confirmed responsive.

### Phase 3 + 4 — auth
- Rewrote `src/pages/login.tsx`: validation, friendly error mapping, resend verification + cooldown, verify-email screen, safe Back button.
- Added `src/pages/auth-callback.tsx` for confirmation links.
- Sign-up uses `emailRedirectTo: <origin>/auth/callback`.

### Phase 6 — markdown + code
- Added `src/components/markdown.tsx` (react-markdown, GFM, rehype-highlight, copy button, language label).
- Added monochrome `.hljs*` styles in `src/index.css`.
- Chat now renders assistant replies (and streaming replies) as markdown; user messages stay plain.

### Phase 7 — quality + performance
- React Query defaults: `staleTime: 30s`, no window-focus refetch, 1 retry.
- AI context limited to last 20 messages.
- Server input validation + field limits.
- Health check excluded from rate limiting; global limit raised to 600/15 min.

### Phase 8 — production readiness
- Verified `npm start` (production mode) boots and serves the SPA + API.
- Added deployment documentation to `README.md`.
- `npm run build` and `npm run typecheck` pass; `npm audit --omit=dev` clean.

---

## 7. Verification log

| Check | Result |
|---|---|
| `npm run typecheck` | ✅ exit 0 |
| `npm run build` | ✅ exit 0 (vendor-split; largest chunk ~347 kB / 105 kB gzip, no warning) |
| `npm start` on `PORT=8090`, `NODE_ENV=production` | ✅ `Server listening on port 8090`, health 200, `/` 200 |
| Deep links via `vite preview` (`/`, `/dashboard`, `/chat`, `/settings`) | ✅ all 200 and served `index.html` |
| `vercel.json` parses | ✅ 1 rewrite, 2 header rules |
| `PUT /api/user/profile` without token | ✅ 401 |
| 500 KB avatar round-trip to Postgres | ✅ 682,690-char data URL stored & read |
| Full avatar test row cleanup | ✅ 0 rows left |
| `npm audit --omit=dev` | ✅ 0 vulnerabilities |
| Dev server health (`:8080/api/healthz`, `:5173`) | ✅ 200 |

### Not verified here (owner must check)
- Authenticated browser flows (no user password in this environment).
- Real file upload via the browser.
- NVIDIA chat streaming after the markdown/mobile changes (API path unchanged; previously verified end-to-end).
- Vercel/Render live deployments.

---

## 8. Manual actions required from owner

- Supabase Dashboard → Authentication → URL Configuration:
  - Site URL: `https://keenai.vercel.app`
  - Redirect URLs: `https://keenai.vercel.app/**`, `http://localhost:5173/**`
- Supabase → Auth → Email: keep confirmation ON; configure custom SMTP for reliable delivery (default sender is rate-limited).
- Vercel → Project → Settings → Environment Variables (Production):
  - `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_BASE_URL=https://keen-ai-api.onrender.com`
  - Redeploy after changing them.
- Render → Environment:
  - `DATABASE_URL`, `NVIDIA_API_KEY`, `CORS_ORIGIN=https://keenai.vercel.app`, `TRUST_PROXY=1`, `NODE_ENV=production`
  - `SUPABASE_URL`, `SUPABASE_ANON_KEY` (so the API can verify tokens)
- Rotate secrets that were shared in plaintext (NVIDIA key, DB password).
- Optionally replace `sslmode=no-verify` with a verified CA bundle for the Supabase pooler.

---

## 9. Known limitations / open questions

- No automated test suite; verification is typecheck + build + targeted curl/DB checks.
- Cannot sign in to production Supabase from this environment (no user password), so authenticated browser flows must be verified by the owner.
- Main JS is split into cacheable vendor chunks; largest is ~347 kB (105 kB gzip).
- `sslmode=no-verify` is used for the Supabase pooler; acceptable but not ideal.
- Server connects as the DB owner; RLS is enabled with no policies as defense-in-depth.
- `next-themes` logs a dev-only React warning about a `<script>` tag; cosmetic.
- npm is configured with `save=false` globally on this machine — use `npm install --save <pkg>` so dependencies are recorded.

---

## 10. Post-handoff audit (2026-12-01)

Reviewed all phase work done by the previous model. One build blocker was found and fixed.

### Fixed in this audit
- **Build blocker:** `src/pages/login.tsx` assigned to an undeclared `sameOrigin` variable in `goBack()` (`TS2304`). Declared it locally.
- **Auth trap:** the Back button fell back to `/dashboard`; when logged out that immediately redirects to `/login`, so Back appeared to do nothing. Fallback is now `/` (landing).
- **Signup form:** Display Name field is now only shown in Create Account mode (it previously appeared on Sign In).
- **Profile name:** the name captured at sign-up (`user_metadata.display_name`) is now used by the profile page, settings form, and sidebar avatar until a `user_profiles` row is saved. (The row itself is still created on first settings save.)
- **Markdown:** registered `jsx` → javascript, `tsx` → typescript, `html` → xml so those fences highlight (the lowlight common bundle lacks those aliases).
- **Mobile keyboard:** shell uses `h-dvh`, chat uses `calc(100dvh - 7rem)`, and the viewport meta sets `interactive-widget=resizes-content`.
- **Dependency audit:** `cross-spawn` 7.0.6 (critical, via `cross-env`) updated to 7.1.2 in `package-lock.json`; `npm audit --omit=dev` is clean.

### Verified after audit
- `npm run typecheck` → exit 0
- `npm run build` → exit 0 (all chunks under 500 kB, no size warning)
- `npm start` with `NODE_ENV=production` → server boots, `/api/healthz` 200, `/api/user/token-usage` 401 without auth
- unauthenticated `/api/user/profile` and `/api/artifacts` → 401
- `npm audit --omit=dev` → 0 vulnerabilities
- token-usage SQL validated against the live DB (returns per-day rows; totals match `/user/stats`)
- `Markdown` server-render test → filename header, language label, copy button, and `hljs` highlight all present

### Still open (owner action only)
- **Authenticated browser flows** still need the owner to verify (no password available here): sign in, upload avatar, send a chat message, expand the chart, confirm email link.
- **Production deploy** must be performed by the owner after setting the environment variables listed in §8/README.

### Closed in this follow-up pass (2026-12-01)
- **Chat URL state:** selected conversation is mirrored to `?conversation=<id>` via `history.replaceState`, restored on refresh/deep-link, and synced on back/forward. Deleting the active conversation clears it; deleting another keeps the open one.
- **Streaming performance:** the in-flight assistant bubble now renders plain text (no markdown re-parse per token); the final message renders markdown once. Auto-scroll jumps while streaming and smooth-scrolls when done.
- **Bundle splitting:** `vite.config.ts` uses `build.rolldownOptions.output.codeSplitting.groups` to split `react-vendor`, `motion`, `markdown`, and `vendor`. Every chunk is now under the 500 kB warning threshold.
- **Error boundary:** `src/components/error-boundary.tsx` wraps `<App />` in `main.tsx` (reload / go-home recovery).
- **Phase 5 charts:** added a dependency-free monochrome token-usage bar chart (`src/components/token-chart.tsx`) on the dashboard with an expandable modal (backdrop, close, Escape, scroll lock, taller responsive bars). Backed by `GET /api/user/token-usage?days=7` (1–30 days, UTC, zero-filled), validated against the live DB.
- **Markdown filenames:** fenced blocks like ```` ```tsx src/App.tsx ```` now show the filename header; the internal `node` prop is no longer spread onto DOM elements.

