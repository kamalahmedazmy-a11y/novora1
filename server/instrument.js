// Sentry initialization (side-effect import).
//
// This file MUST be imported as early as possible in the bootstrap (after
// dotenv.config() so SENTRY_DSN is available). When no SENTRY_DSN is set this
// is a complete no-op: Sentry is never initialized, so dev/test never error or
// make network calls.
import * as Sentry from '@sentry/node';

if (process.env.SENTRY_DSN) {
    Sentry.init({
        dsn: process.env.SENTRY_DSN,
        environment: process.env.NODE_ENV || 'development',
        tracesSampleRate: 0,
    });
}
