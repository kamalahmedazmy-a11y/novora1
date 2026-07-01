# Changelog

All notable changes to Novora are documented here.

## [Phase 1] — Reliability & Quality (الموثوقية والجودة)

Branch: `feat/phase-1`. QA gate: **54 tests green**, coverage **81% lines / 79% statements / 71% branches** on the critical routes + reliability layer (gate ≥60%).

### Added
- **Automated tests (1.1):** Vitest + Supertest + `mongodb-memory-server`. Suites cover auth (login/register/refresh rotation/forgot-reset/verify), the auth & role & ownership middleware, the soft-delete plugin, opt-in pagination, tenant isolation, and a health check. See `tests/`, `vitest.config.js`. Scripts: `npm test`, `npm run test:coverage`.
- **Central request logging (1.3):** `pino` + `pino-http` with a per-request UUID (`req.id`). One structured line per request (method/url/status/responseTime). Silent under `NODE_ENV=test`. See `server/utils/logger.js`.
- **Error tracking (1.4):** `@sentry/node`, initialized in `server/instrument.js` and wired via `Sentry.setupExpressErrorHandler`. Fully gated behind `SENTRY_DSN` — a no-op (no init, no network) when unset.
- **Health check (1.5):** `GET /api/health` returns `{status, db, uptime, timestamp}` — 200 when the DB is connected, 503 when not.
- **Pagination (1.2):** `server/utils/paginate.js` (`paginate`, `isPaginated`). Opt-in and backward compatible — endpoints return the `{items,total,page,limit,pages}` envelope only when `?page`/`?limit` is present; otherwise the original array. Applied to school users/attendance, invoices, announcements, notifications, messages, homework. Verified: a 2000-user list returns one page fast.
- **Soft delete (1.7):** global Mongoose plugin (`server/plugins/softDelete.js`) — adds `isDeleted`/`deletedAt`, hides deleted docs by default, with `softDelete()`/`restore()`/`findDeleted()` and a `withDeleted` escape hatch. `DELETE /school/users/:id` and `DELETE /school/subjects/:id` now soft-delete.
- **Index review (1.6):** compound indexes added across hot query paths (Attendance, Exam, ExamAttempt, Question, ChatMessage, Bus*, Task, Homework, Enrollment, Schedule, Progress, LeaveRequest) — driven by actual route query shapes.
- **Migrations (1.8):** `migrate-mongo` set up (`migrate-mongo-config.cjs` + ESM discovery shim). First migration ports the default-school seed to a reversible `up`/`down`. Scripts: `npm run migrate:up|down|status`.

### Changed
- Split `server/server.js` into `server/app.js` (the configured, side-effect-free Express app, exported for tests) and `server/server.js` (bootstrap: Sentry init, DB connect, listen).

### Fixed
- **Mongoose 9 middleware compatibility:** document (`pre('save')`) and query pre-hooks in the tenant and soft-delete plugins called a `next()` callback that Mongoose 9 no longer passes, which threw `next is not a function` on every save/query. Converted both to the Mongoose 9 sync-hook style. (Latent production bug surfaced by the new test suite.)
