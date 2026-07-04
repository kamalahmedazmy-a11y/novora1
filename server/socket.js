// Live bus GPS tracking over WebSockets (socket.io) — fully local, no external
// provider. A bus_supervisor emits its location; the server broadcasts it to a
// per-route room that parents subscribe to.
//
// Event contract:
//   client → server  `bus:location`   { routeId, lat, lng }   (supervisors only)
//   server → room     `bus:location:update` { routeId, lat, lng, at }
//                     broadcast to room `route:<routeId>`
//   client → server  `bus:subscribe`  { routeId } | { studentId }
//                     (joins `route:<routeId>`; parents may pass a studentId and
//                      the server resolves + verifies the route best-effort)
//   server → socket   `bus:subscribed` { routeId }  (ack on success)
//   server → socket   `bus:error`      { message }  (on rejected action)
//
// Auth: every connection must present a JWT in socket.handshake.auth.token,
// verified with process.env.JWT_SECRET. The decoded { id, schoolId, role } is
// attached to socket.data.user.

import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';

// Guard against duplicate initialization (e.g. hot reload / repeated calls).
let ioInstance = null;

const roomFor = (routeId) => `route:${routeId}`;

export function initSockets(httpServer, options = {}) {
    if (ioInstance) return ioInstance;

    const io = new Server(httpServer, {
        cors: options.cors || { origin: (process.env.CLIENT_ORIGINS || '').split(',').map(o => o.trim()).filter(Boolean) || true },
        path: options.path || '/socket.io',
    });

    // --- Auth handshake: verify the JWT, reject on failure ---
    io.use((socket, next) => {
        try {
            const token = socket.handshake.auth && socket.handshake.auth.token;
            if (!token) return next(new Error('Not authorized, no token'));
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            socket.data.user = {
                id: decoded.id,
                schoolId: decoded.schoolId,
                role: decoded.role,
            };
            return next();
        } catch {
            return next(new Error('Not authorized, token failed'));
        }
    });

    io.on('connection', (socket) => {
        const user = socket.data.user || {};

        // Supervisor pushes a GPS fix for their route → broadcast to the room.
        socket.on('bus:location', (payload = {}) => {
            if (user.role !== 'bus_supervisor') {
                return socket.emit('bus:error', { message: 'Only supervisors can share location' });
            }
            const { routeId, lat, lng } = payload;
            if (!routeId || typeof lat !== 'number' || typeof lng !== 'number') {
                return socket.emit('bus:error', { message: 'Invalid location payload' });
            }
            io.to(roomFor(routeId)).emit('bus:location:update', {
                routeId,
                lat,
                lng,
                at: new Date().toISOString(),
            });
        });

        // Parents/others subscribe to a route room. If a studentId is given
        // instead of a routeId, resolve the route and (best-effort) verify the
        // parent is linked to that student.
        socket.on('bus:subscribe', async (payload = {}) => {
            try {
                let routeId = payload.routeId;

                if (!routeId && payload.studentId) {
                    routeId = await resolveRouteForStudent(user, payload.studentId);
                }

                if (!routeId) {
                    return socket.emit('bus:error', { message: 'No route to subscribe to' });
                }

                socket.join(roomFor(routeId));
                socket.emit('bus:subscribed', { routeId: String(routeId) });
            } catch {
                socket.emit('bus:error', { message: 'Subscription failed' });
            }
        });

        socket.on('bus:unsubscribe', (payload = {}) => {
            if (payload.routeId) socket.leave(roomFor(payload.routeId));
        });
    });

    ioInstance = io;
    return io;
}

// Best-effort resolution of a student's bus route with a parent-link check.
// Models are imported lazily so socket.js stays importable/testable without a
// DB connection. Any failure (no DB, model missing) resolves to null.
async function resolveRouteForStudent(user, studentId) {
    try {
        const { default: BusStudent } = await import('./models/BusStudent.js');
        const query = { studentId };
        if (user.schoolId) query.schoolId = user.schoolId;
        const bs = await BusStudent.findOne(query).select('routeId').lean();
        if (!bs) return null;

        // Best-effort parent-link verification. Parents may only subscribe to a
        // route their child rides on; other roles are trusted here.
        if (user.role === 'parent') {
            const { default: User } = await import('./models/User.js');
            const parent = await User.findById(user.id).select('parentOf').lean();
            const owned = (parent?.parentOf || []).map(String);
            if (!owned.includes(String(studentId))) return null;
        }
        return bs.routeId;
    } catch {
        return null;
    }
}

// Exposed for tests / graceful shutdown.
export function getIO() {
    return ioInstance;
}

export function _resetForTests() {
    ioInstance = null;
}
