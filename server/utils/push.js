/**
 * Pluggable PUSH-notification utility (Firebase Cloud Messaging).
 *
 * Like the mailer, the real provider (firebase-admin) is loaded lazily and is
 * OPTIONAL: without credentials, or if the SDK isn't installed, delivery falls
 * back to console logging — it never crashes and never throws.
 *
 * To go live, run `npm i firebase-admin` and configure ONE of:
 *   - GOOGLE_APPLICATION_CREDENTIALS  (path to a service-account JSON file), or
 *   - FIREBASE_SERVICE_ACCOUNT        (the service-account JSON as a string), or
 *   - FCM_SERVER_KEY                  (legacy server key — presence enables the
 *                                      firebase-admin path using ADC).
 */

import DeviceToken from '../models/DeviceToken.js';

let cachedApp = null;      // memoised firebase-admin app
let initAttempted = false; // avoid re-importing on every call once we fail

// True when any FCM credential/config is present.
function pushConfigured() {
    return !!(
        process.env.FCM_SERVER_KEY ||
        process.env.GOOGLE_APPLICATION_CREDENTIALS ||
        process.env.FIREBASE_SERVICE_ACCOUNT
    );
}

// Lazily import + initialise firebase-admin exactly once. Returns null on any
// failure (SDK missing, bad creds) so callers fall back to console.
async function getMessaging() {
    if (cachedApp) {
        try {
            return cachedApp.messaging();
        } catch {
            return null;
        }
    }
    if (initAttempted) return null;
    initAttempted = true;

    try {
        const admin = (await import('firebase-admin')).default;

        // Reuse an already-initialised default app if present.
        if (admin.apps && admin.apps.length) {
            cachedApp = admin.apps[0];
            return cachedApp.messaging();
        }

        let credential;
        if (process.env.FIREBASE_SERVICE_ACCOUNT) {
            const svc = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
            credential = admin.credential.cert(svc);
        } else {
            // GOOGLE_APPLICATION_CREDENTIALS (file path) or ADC.
            credential = admin.credential.applicationDefault();
        }

        cachedApp = admin.initializeApp({ credential });
        return cachedApp.messaging();
    } catch {
        return null;
    }
}

/**
 * Send a push notification to every registered device of a user.
 * @returns {Promise<{ delivered: boolean, channel: string, count: number }>}
 * Never throws.
 */
export async function sendPushToUser(userId, { title, body, data } = {}) {
    if (!userId) return { delivered: false, channel: 'skipped', count: 0 };

    let tokens = [];
    try {
        const docs = await DeviceToken.find({ userId }).select('token').lean();
        tokens = docs.map(d => d.token).filter(Boolean);
    } catch {
        // DB error — treat as nothing to send.
        tokens = [];
    }

    if (!tokens.length) return { delivered: false, channel: 'skipped', count: 0 };

    if (pushConfigured()) {
        try {
            const messaging = await getMessaging();
            if (messaging) {
                // Normalise data payload values to strings (FCM requirement).
                const dataPayload = data
                    ? Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)]))
                    : undefined;
                await messaging.sendEachForMulticast({
                    tokens,
                    notification: { title, body },
                    data: dataPayload,
                });
                return { delivered: true, channel: 'fcm', count: tokens.length };
            }
        } catch {
            // Fall through to the console fallback below.
        }
    }

    console.log('[push:console] PUSH ->', String(userId), '|', title, body ? '| ' + body : '', '| tokens:', tokens.length);
    return { delivered: false, channel: 'console', count: tokens.length };
}
