import Notification from '../models/Notification.js';
import User from '../models/User.js';
import { sendEmail, sendSms, sendWhatsApp } from './mailer.js';
import { sendPushToUser } from './push.js';

/**
 * Shared notification helpers. Other features (attendance alerts, announcements,
 * leave approvals, fee reminders, ...) call these instead of touching the model.
 *
 * Every in-app notification ALSO attempts email + SMS + WhatsApp + push
 * delivery (best-effort, non-blocking) via the pluggable mailer/push utils.
 * Without SMTP/Twilio/FCM env vars these just log to the console — so callers
 * never need to change when real delivery is later switched on.
 */

// Fire email + SMS + WhatsApp for a set of recipients without blocking the caller.
async function dispatchExternal(recipientIds, payload) {
    try {
        const users = await User.find({ _id: { $in: recipientIds } }).select('email phone').lean();
        const text = `${payload.title}${payload.body ? '\n\n' + payload.body : ''}`;
        const smsBody = `${payload.title}: ${payload.body || ''}`.trim();
        await Promise.all(users.flatMap(u => [
            u.email ? sendEmail({ to: u.email, subject: payload.title, text }) : null,
            u.phone ? sendSms({ to: u.phone, body: smsBody }) : null,
            u.phone ? sendWhatsApp({ to: u.phone, body: smsBody }) : null,
        ].filter(Boolean)));
    } catch (e) {
        console.error('dispatchExternal failed:', e.message);
    }
}

// Fire push notifications to a set of recipients without blocking the caller.
async function dispatchPush(recipientIds, payload) {
    try {
        await Promise.all(recipientIds.map(id => sendPushToUser(id, {
            title: payload.title,
            body: payload.body || '',
            data: payload.link ? { link: payload.link } : undefined,
        })));
    } catch (e) {
        console.error('dispatchPush failed:', e.message);
    }
}

// Notify a single user (in-app + email/SMS).
export async function notifyUser(schoolId, recipientId, { type = 'general', title, body = '', link = '' }) {
    if (!recipientId) return null;
    const doc = await Notification.create({ schoolId, recipientId, type, title, body, link });
    dispatchExternal([recipientId], { title, body, link }); // fire-and-forget
    dispatchPush([recipientId], { title, body, link });     // fire-and-forget
    return doc;
}

// Notify many users at once (one document each, for per-user read state).
export async function notifyUsers(schoolId, recipientIds, payload) {
    const ids = [...new Set((recipientIds || []).map(String))];
    if (!ids.length) return [];
    const docs = ids.map(recipientId => ({
        schoolId, recipientId,
        type: payload.type || 'general',
        title: payload.title,
        body: payload.body || '',
        link: payload.link || '',
    }));
    const created = await Notification.insertMany(docs);
    dispatchExternal(ids, payload); // fire-and-forget
    dispatchPush(ids, payload);     // fire-and-forget
    return created;
}

// Broadcast to every active user in a role within a school (fan-out).
export async function notifyRole(schoolId, role, payload) {
    const users = await User.find({ schoolId, role, isActive: true }).select('_id').lean();
    return notifyUsers(schoolId, users.map(u => u._id), payload);
}
