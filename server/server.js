import dotenv from 'dotenv';
dotenv.config();

// --- OBSERVABILITY:SENTRY-INIT — Agent A inserts Sentry.init() here (must run before app handles requests) ---
// Import as early as possible (after dotenv so SENTRY_DSN is loaded). The
// import side-effect calls Sentry.init() only when SENTRY_DSN is set; otherwise
// it is a complete no-op.
import './instrument.js';

import http from 'http';
import connectDB from './config/db.js';
import app from './app.js';
import { initSockets } from './socket.js';

// Fail fast if critical secrets are missing — never fall back to a weak default.
if (!process.env.JWT_SECRET) {
    console.error('FATAL: JWT_SECRET is not set. Refusing to start.');
    process.exit(1);
}

// Connect Database (non-fatal: the API returns JSON 503 until the DB is reachable)
connectDB();

// Last-resort safety nets: never let an unhandled error silently kill the
// process and leave the frontend with an empty response.
process.on('unhandledRejection', (reason) => console.error('UnhandledRejection:', reason));
process.on('uncaughtException', (err) => console.error('UncaughtException:', err.message));

const PORT = process.env.PORT || 5000;

// Wrap Express in an http.Server so socket.io can share the same port, then
// initialize live bus GPS tracking sockets before listening.
const httpServer = http.createServer(app);
initSockets(httpServer);

httpServer.listen(PORT, () => console.log(`Server started on port ${PORT}`));
