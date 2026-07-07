import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import crypto from 'crypto';
import pinoHttp from 'pino-http';
import * as Sentry from '@sentry/node';
import logger from './utils/logger.js';

// Import Middleware
import protect from './middleware/authMiddleware.js';
import { tenantMiddleware, tenantPlugin } from './middleware/tenantMiddleware.js';
import softDeletePlugin from './plugins/softDelete.js';

// Import Routes
import authRoutes from './routes/auth.js';
import progressRoutes from './routes/progress.js';
import chapterRoutes from './routes/chapters.js';
import adminRoutes from './routes/admin.js';
import schoolRoutes from './routes/school.js';
import teacherRoutes from './routes/teacher.js';
import studentRoutes from './routes/student.js';
import parentRoutes from './routes/parent.js';
import rankingRoutes from './routes/ranking.js';
import dashboardRoutes from './routes/dashboard.js';
import notificationRoutes from './routes/notifications.js';
import staffingRoutes from './routes/staffing.js';
import announcementRoutes from './routes/announcements.js';
import incidentRoutes from './routes/incidents.js';
import leaveRoutes from './routes/leave.js';
import financeRoutes from './routes/finance.js';
import reportcardRoutes from './routes/reportcard.js';
import importerRoutes from './routes/importer.js';
import homeworkRoutes from './routes/homework.js';
import calendarRoutes from './routes/calendar.js';
import messageRoutes from './routes/messages.js';
import fileRoutes from './routes/files.js';
import busRoutes from './routes/bus.js';
import billingRoutes from './routes/billing.js';
import analyticsRoutes from './routes/analytics.js';
import pushRoutes from './routes/push.js';
import kidsRoutes from './routes/kids.js';

// Register global mongoose plugins BEFORE any model is compiled.
// tenantPlugin: scopes every query to the caller's schoolId.
// softDeletePlugin: hides soft-deleted documents by default.
mongoose.plugin(tenantPlugin);
mongoose.plugin(softDeletePlugin);

const app = express();

// --- OBSERVABILITY:REQUEST-LOGGING (pino-http) — Agent A inserts here ---
// Structured per-request logging. pino-http attaches `req.id` and `req.log`
// and, by default, logs one line per request with method, url, status code and
// response time. A fresh UUID per request gives us a correlatable request id.
app.use(pinoHttp({
    logger,
    genReqId: () => crypto.randomUUID(),
}));

// Init Middleware
app.use(helmet()); // secure HTTP headers

// CORS — restrict to known origins when configured, otherwise allow (dev).
const allowedOrigins = (process.env.CLIENT_ORIGINS || '').split(',').map(o => o.trim()).filter(Boolean);
app.use(cors(allowedOrigins.length
    ? { origin: allowedOrigins, credentials: true }
    : {}));

app.use(express.json({ limit: '1mb', extended: false }));

// Rate limiting: a general cap on the whole API + a strict cap on auth.
// Both return JSON so the frontend can always parse the response.
const apiLimiter = rateLimit({
    windowMs: 60 * 1000, max: 200, standardHeaders: true, legacyHeaders: false,
    message: { message: 'Too many requests, please slow down.' },
});
const authLimiter = rateLimit({
    windowMs: 60 * 1000, max: 5, standardHeaders: true, legacyHeaders: false,
    message: { message: 'Too many attempts, please try again in a minute.' },
});
// Rate limiters are disabled under test to keep the suite deterministic.
if (process.env.NODE_ENV !== 'test') {
    app.use('/api', apiLimiter);
}

// DB guard: if MongoDB is not connected, return a clean JSON 503 instead of
// hanging or returning an empty body. (readyState 1 = connected.)
app.use('/api', (req, res, next) => {
    if (req.path === '/health') return next(); // health endpoint reports status itself
    if (mongoose.connection.readyState !== 1) {
        return res.status(503).json({ message: 'Database temporarily unavailable. Please try again shortly.' });
    }
    next();
});

// Health check (for monitoring / load balancers)
app.get('/api/health', (req, res) => {
    const dbUp = mongoose.connection.readyState === 1;
    res.status(dbUp ? 200 : 503).json({
        status: dbUp ? 'ok' : 'degraded',
        db: dbUp ? 'connected' : 'disconnected',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
    });
});

// Define Routes
const authMiddlewareChain = process.env.NODE_ENV !== 'test' ? [authLimiter] : [];
app.use('/api/auth', ...authMiddlewareChain, authRoutes); // Public / internal routing (brute-force protected)

// Protected and Tenant-scoped routes
app.use('/api/progress', protect, tenantMiddleware, progressRoutes);
app.use('/api/chapters', protect, tenantMiddleware, chapterRoutes);
app.use('/api/school', protect, tenantMiddleware, schoolRoutes);
app.use('/api/teacher', protect, tenantMiddleware, teacherRoutes);
app.use('/api/student', protect, tenantMiddleware, studentRoutes);
app.use('/api/parent', protect, tenantMiddleware, parentRoutes);
app.use('/api/admin', protect, tenantMiddleware, adminRoutes);
app.use('/api/ranking', protect, tenantMiddleware, rankingRoutes);
app.use('/api/dashboard', dashboardRoutes); // protect + allowRoles applied inside the router
app.use('/api/notifications', notificationRoutes); // protect applied inside the router
app.use('/api/staffing', staffingRoutes); // protect applied inside the router
app.use('/api/announcements', announcementRoutes);
app.use('/api/incidents', incidentRoutes);
app.use('/api/leave', leaveRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/reportcard', reportcardRoutes);
app.use('/api/import', importerRoutes);
app.use('/api/homework', homeworkRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/bus', busRoutes);
app.use('/api/billing', billingRoutes); // protect applied inside (webhook is public)
app.use('/api/analytics', analyticsRoutes); // protect applied inside the router
app.use('/api/push', pushRoutes); // protect applied inside the router
app.use('/api/kids', protect, tenantMiddleware, kidsRoutes);

// JSON 404 for any unmatched API route (prevents Express' default HTML 404,
// which would make the frontend's response.json() throw "Unexpected end of JSON input").
app.use('/api', (req, res) => {
    res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
});

// --- OBSERVABILITY:SENTRY-ERROR-HANDLER — Agent A inserts here (before the final handler) ---
// Capture unexpected errors in Sentry (v10 API). Only attached when a DSN is
// configured so dev/test never initialize Sentry or make network calls. This
// must come AFTER routes/404 but BEFORE the custom JSON error handler, which
// remains the LAST middleware and still produces the JSON response.
if (process.env.SENTRY_DSN) {
    Sentry.setupExpressErrorHandler(app);
}

// Error Handling Middleware — log full detail server-side, never leak it to
// the client on a 500 in production. ALWAYS responds with JSON.
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (res.headersSent) return next(err);
    const status = err.status || 500;
    logger.error({ reqId: req.id, err: err.stack || err.message }, 'Server Error');
    const isProd = process.env.NODE_ENV === 'production';
    const message = (status < 500)
        ? (err.message || 'Request error')          // client errors: safe to show
        : (isProd ? 'Internal Server Error' : (err.message || 'Internal Server Error'));
    res.status(status).json({ message });
});

export default app;
