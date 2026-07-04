# Changelog

All notable changes to Novora are documented here.

## [Phase 3] — Real Integrations (التكاملات الحقيقية)

Branch: `feat/phase-1`. Gate: **16 new tests** (`tests/phase3.test.js`), **87 tests green** total, `vite build` succeeds. Every integration follows the "optional provider + safe fallback" pattern already used by `mailer.js`: with no provider keys set, each feature runs fully in sandbox/local/console mode (testable with zero external accounts); setting the relevant env vars (documented in `.env.example`) switches it to the real provider with no caller-side changes.

### Added
- **Real payment gateway (3.1):** `server/utils/payments.js` — `createCheckoutSession` / `verifyAndParseWebhook`, Stripe when `STRIPE_SECRET_KEY` is set (lazy-imported, falls back to sandbox on any failure), sandbox otherwise (URL points back at the webhook so a payment can be completed end-to-end with no external account). `POST /api/finance/invoices/:id/checkout` now returns a session instead of simulating payment; `POST /api/finance/webhook` (public) marks the invoice paid idempotently.
- **Real email (3.2):** `sendEmail` in `server/utils/mailer.js` now tries SendGrid (`SENDGRID_API_KEY`) before SMTP, then console.
- **SMS/WhatsApp (3.3):** new `sendWhatsApp` in `mailer.js` via Twilio's WhatsApp channel (`TWILIO_WHATSAPP_FROM`); `notify.js` fans out WhatsApp alongside email/SMS.
- **Push notifications (3.4):** `DeviceToken` model + `server/utils/push.js` (`sendPushToUser`, Firebase Cloud Messaging when configured, else console) + `server/routes/push.js` (`POST /register`, `POST /unregister`); wired into `notify.js` so every notification also attempts push.
- **Cloud file storage (3.5):** `server/utils/storage.js` — `putObject` / `getSignedDownloadUrl`, S3 when `AWS_S3_BUCKET` + credentials are set (lazy-imported AWS SDK, signed download URLs), local disk otherwise. `routes/files.js` now buffers uploads in memory and 302-redirects S3-backed downloads to a signed URL.
- **Live bus tracking (3.6):** `server/socket.js` — JWT-authenticated socket.io server; `bus_supervisor` clients emit `bus:location`, broadcast to a per-route room parents join via `bus:subscribe`. `BusSupervisorDashboard` gets a share/stop-sharing toggle (geolocation `watchPosition`); `ParentDashboard` gets a live Leaflet map that follows the bus in real time.

## [Phase 4] — Commercial Layer (الطبقة التجارية)

Branch: `feat/phase-1`. Gate: **71 tests green** (9 new API-level E2E for billing/gating/analytics/MRR), `vite build` succeeds. Real payment-provider wiring is deferred to Phase 3; this phase builds the provider-agnostic commercial structure with a clean Stripe seam.

### Added
- **Subscriptions & billing (4.1):** `Subscription` model + `server/routes/billing.js` — `GET /plans`, `GET/POST /subscription`, `POST /subscribe`, `POST /cancel`, and a **public** `POST /webhook` that idempotently syncs status (`invoice.paid`→active+extend, `invoice.payment_failed`→past_due, `subscription.deleted`→canceled). School-scoped and authorization-checked. `server/config/plans.js` is the single source of truth (free $0 / basic $29 / premium $99 + feature sets).
- **Feature gating (4.2):** `server/middleware/planGuard.js` `requireFeature(key)` — 403s when the school's plan/status doesn't include a feature; wired into `POST /api/teacher/exams` (exams require basic+).
- **Enhanced super admin (4.4):** `GET /api/admin/overview` (MRR, school/user counts, per-plan counts); `AdminDashboard` shows metrics + per-school plan/status and can change a school's plan.
- **Analytics & reports (4.6):** `server/routes/analytics.js` — `/summary` (attendance rate, avg exam score, finance), `/attendance` (per-class + per-month), and `/export.xlsx` (SheetJS). A Reports/Analytics tab in the school dashboard with KPI cards, a lightweight bar chart, and Excel download.
- **Onboarding wizard (4.3):** `src/pages/onboarding/OnboardingWizard.jsx` (+ `/onboarding` route) — profile → import students (Excel via SheetJS) → add teachers → done, reusing `/api/import/users`, `/api/school/settings`, `/api/school/academic-years`.
- **White-labeling (4.5):** `SchoolContext` applies each school's `brandColor` (CSS custom properties) + `logoUrl`, resetting to the default theme when absent.

### Schema
- `School` gains `subscriptionStatus`, `trialEndsAt`, `brandColor` (mirrors of the authoritative `Subscription`).

## [Phase 2] — Completing the UIs (إكمال الواجهات)

Branch: `feat/phase-1`. Gate: **62 tests green** (55 Phase 1 + 7 new API-level E2E covering every Phase 2 feature across roles), `vite build` succeeds, and the three role dashboards have no leftover hardcoded English.

### Added
- **Homework with attachment (2.1):** `Homework` gains `attachmentId`; the teacher can create homework and attach a file (upload → link `attachmentId`); enrolled students see it and download the file (authenticated blob download). `homework.js` now populates the attachment name.
- **Message attachments (2.2):** teacher / parent / admin message composers can attach a file (upload → send `attachmentId`); the recipient sees a download control. (Messaging already ran on `ChatMessage`.)
- **Bus management UI (2.5):** a Transport tab in the admin dashboard builds a full line — create bus → create route (bus + supervisor + lead minutes) → add student stops — against the existing `/api/bus/*` API.
- **Parent "cancel tomorrow's ride" (2.6):** per-child button → `POST /api/bus/absence`, with graceful handling when a child isn't on a route.
- **School settings (2.7):** `School.settings` gains `logoUrl`, `academicYearLabel`, `bellTimes[]`; `GET`/`PATCH /api/school/settings`; a Settings tab to edit them.
- **Full RTL Arabic localization (2.3):** teacher / student / parent dashboards fully driven by `t()` (343 i18n keys, en/ar parity), flipping to RTL on toggle with no leftover English.

### Removed
- **Legacy messaging (2.4):** deleted the unused `Message` model and the dead `/api/dashboard/messages*` routes; the app runs entirely on `ChatMessage` / `/api/messages`.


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
