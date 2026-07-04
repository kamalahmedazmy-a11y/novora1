import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import fs from 'fs';
import http from 'http';
import { io as ioClient } from 'socket.io-client';
import jwt from 'jsonwebtoken';
import app from '../server/app.js';
import { makeSchool, makeUser, tokenFor } from './helpers.js';
import Invoice from '../server/models/Invoice.js';
import Attachment from '../server/models/Attachment.js';
import DeviceToken from '../server/models/DeviceToken.js';
import { createCheckoutSession, verifyAndParseWebhook } from '../server/utils/payments.js';
import { sendPushToUser } from '../server/utils/push.js';
import { putObject, getSignedDownloadUrl, localPath, isS3Enabled } from '../server/utils/storage.js';
import { sendEmail, sendSms, sendWhatsApp } from '../server/utils/mailer.js';
import { initSockets, getIO, _resetForTests } from '../server/socket.js';

const bearer = (t) => ({ Authorization: `Bearer ${t}` });

// ---- 3.1 Payments (sandbox checkout + webhook) -------------------------
describe('3.1 payments (sandbox)', () => {
    it('creates a sandbox checkout session pointing back at the webhook', async () => {
        const session = await createCheckoutSession({ invoiceId: 'abc123', amount: 50, schoolId: 's1' });
        expect(session.provider).toBe('sandbox');
        expect(session.sandbox).toBe(true);
        expect(session.url).toContain('/api/finance/webhook');
        expect(session.url).toContain('invoiceId=abc123');
    });

    it('parses a sandbox webhook body as paid', () => {
        const parsed = verifyAndParseWebhook({ invoiceId: 'xyz' });
        expect(parsed.paid).toBe(true);
        expect(parsed.invoiceId).toBe('xyz');
    });

    it('checkout endpoint returns a sandbox session, then the webhook marks the invoice paid idempotently', async () => {
        const school = await makeSchool();
        const student = await makeUser({ school, role: 'student' });
        const invoice = await Invoice.create({
            schoolId: school._id, studentId: student._id, amount: 100, dueDate: new Date(),
        });

        const checkout = await request(app)
            .post(`/api/finance/invoices/${invoice._id}/checkout`)
            .set(bearer(tokenFor(student)))
            .send({});
        expect(checkout.status).toBe(200);
        expect(checkout.body.sandbox).toBe(true);
        expect(checkout.body.provider).toBe('sandbox');

        const webhook1 = await request(app).post('/api/finance/webhook').send({ invoiceId: String(invoice._id) });
        expect(webhook1.status).toBe(200);
        expect(webhook1.body.applied).toBe(true);
        expect((await Invoice.findById(invoice._id)).status).toBe('paid');

        // Second delivery of the same event is a no-op (idempotent), not an error.
        const webhook2 = await request(app).post('/api/finance/webhook').send({ invoiceId: String(invoice._id) });
        expect(webhook2.status).toBe(200);
        expect(webhook2.body.applied).toBe(true);
    });

    it('rejects checkout for an invoice that is already paid', async () => {
        const school = await makeSchool();
        const student = await makeUser({ school, role: 'student' });
        const invoice = await Invoice.create({
            schoolId: school._id, studentId: student._id, amount: 100, dueDate: new Date(),
            status: 'paid', paidAmount: 100, paidAt: new Date(),
        });
        const res = await request(app)
            .post(`/api/finance/invoices/${invoice._id}/checkout`)
            .set(bearer(tokenFor(student)));
        expect(res.status).toBe(400);
    });
});

// ---- 3.2 / 3.3 Email, SMS, WhatsApp (console fallback) -----------------
describe('3.2/3.3 mailer fallbacks (no provider configured)', () => {
    it('sendEmail falls back to console without SMTP/SendGrid configured', async () => {
        const res = await sendEmail({ to: 'a@test.io', subject: 'Hi', text: 'body' });
        expect(res.delivered).toBe(false);
        expect(res.channel).toBe('console');
    });

    it('sendSms falls back to console without Twilio configured', async () => {
        const res = await sendSms({ to: '+10000000000', body: 'hi' });
        expect(res.delivered).toBe(false);
        expect(res.channel).toBe('console');
    });

    it('sendWhatsApp falls back to console without Twilio configured', async () => {
        const res = await sendWhatsApp({ to: '+10000000000', body: 'hi' });
        expect(res.delivered).toBe(false);
        expect(res.channel).toBe('console');
    });
});

// ---- 3.4 Push notifications --------------------------------------------
describe('3.4 push notifications', () => {
    it('registers and unregisters a device token', async () => {
        const school = await makeSchool();
        const user = await makeUser({ school, role: 'parent' });
        const token = tokenFor(user);

        const reg = await request(app).post('/api/push/register').set(bearer(token)).send({ token: 'tok-1', platform: 'android' });
        expect(reg.status).toBe(201);
        expect(reg.body.platform).toBe('android');
        expect(await DeviceToken.countDocuments({ userId: user._id })).toBe(1);

        const unreg = await request(app).post('/api/push/unregister').set(bearer(token)).send({ token: 'tok-1' });
        expect(unreg.status).toBe(200);
        expect(await DeviceToken.countDocuments({ userId: user._id })).toBe(0);
    });

    it('sendPushToUser falls back to console with no registered tokens', async () => {
        const school = await makeSchool();
        const user = await makeUser({ school, role: 'parent' });
        const res = await sendPushToUser(user._id, { title: 'Hi', body: 'there' });
        expect(res.delivered).toBe(false);
        expect(res.channel).toBe('skipped');
    });

    it('sendPushToUser falls back to console when FCM is not configured but tokens exist', async () => {
        const school = await makeSchool();
        const user = await makeUser({ school, role: 'parent' });
        await DeviceToken.create({ schoolId: school._id, userId: user._id, token: 'dev-tok', platform: 'web' });
        const res = await sendPushToUser(user._id, { title: 'Hi', body: 'there' });
        expect(res.delivered).toBe(false);
        expect(res.channel).toBe('console');
        expect(res.count).toBe(1);
    });
});

// ---- 3.5 Cloud file storage (local fallback) ---------------------------
describe('3.5 storage (local fallback, no S3 configured)', () => {
    it('reports S3 as disabled without AWS env vars', () => {
        expect(isS3Enabled()).toBe(false);
    });

    it('putObject writes to local disk and getSignedDownloadUrl returns null', async () => {
        const { provider, key } = await putObject({ buffer: Buffer.from('hello'), filename: 'a.txt', mimeType: 'text/plain' });
        expect(provider).toBe('local');
        expect(fs.existsSync(localPath(key))).toBe(true);
        expect(await getSignedDownloadUrl(key)).toBeNull();
        fs.rmSync(localPath(key), { force: true });
    });

    it('uploads and downloads a file end-to-end through the files route', async () => {
        const school = await makeSchool();
        const teacher = await makeUser({ school, role: 'teacher' });
        const token = tokenFor(teacher);

        const upload = await request(app)
            .post('/api/files/upload')
            .set(bearer(token))
            .attach('file', Buffer.from('hello world'), 'note.txt');
        expect(upload.status).toBe(201);

        const att = await Attachment.findById(upload.body._id);
        expect(att.filename).not.toMatch(/^s3:/); // local provider, unprefixed

        const download = await request(app)
            .get(`/api/files/${upload.body._id}/download`)
            .set(bearer(token));
        expect(download.status).toBe(200);
        expect(download.text).toBe('hello world');

        fs.rmSync(localPath(att.filename), { force: true });
    });
});

// ---- 3.6 Live bus tracking (WebSocket) ---------------------------------
describe('3.6 live bus tracking (socket.io)', () => {
    let httpServer;
    let port;

    beforeEach(async () => {
        _resetForTests();
        httpServer = http.createServer();
        await new Promise((resolve) => httpServer.listen(0, resolve));
        port = httpServer.address().port;
        initSockets(httpServer);
    });

    afterEach(async () => {
        getIO()?.close();
        await new Promise((resolve) => httpServer.close(resolve));
        _resetForTests();
    });

    function connect(user) {
        const token = jwt.sign(user, process.env.JWT_SECRET, { expiresIn: '15m' });
        return ioClient(`http://localhost:${port}`, { auth: { token }, transports: ['websocket'], forceNew: true });
    }

    it('rejects a connection with no token', async () => {
        const socket = ioClient(`http://localhost:${port}`, { transports: ['websocket'], forceNew: true });
        const err = await new Promise((resolve) => socket.on('connect_error', resolve));
        expect(err.message).toMatch(/no token/i);
        socket.close();
    });

    it('broadcasts a supervisor location update to subscribed parents in the same route room', async () => {
        const supervisor = connect({ id: 'sup1', schoolId: 's1', role: 'bus_supervisor' });
        const parent = connect({ id: 'par1', schoolId: 's1', role: 'parent' });

        await Promise.all([
            new Promise((resolve) => supervisor.on('connect', resolve)),
            new Promise((resolve) => parent.on('connect', resolve)),
        ]);

        parent.emit('bus:subscribe', { routeId: 'route-1' });
        await new Promise((resolve) => parent.on('bus:subscribed', resolve));

        const update = new Promise((resolve) => parent.on('bus:location:update', resolve));
        supervisor.emit('bus:location', { routeId: 'route-1', lat: 30.1, lng: 31.2 });

        const payload = await update;
        expect(payload.routeId).toBe('route-1');
        expect(payload.lat).toBe(30.1);
        expect(payload.lng).toBe(31.2);

        supervisor.close();
        parent.close();
    });

    it('rejects a location update from a non-supervisor role', async () => {
        const parent = connect({ id: 'par2', schoolId: 's1', role: 'parent' });
        await new Promise((resolve) => parent.on('connect', resolve));

        const err = new Promise((resolve) => parent.on('bus:error', resolve));
        parent.emit('bus:location', { routeId: 'route-1', lat: 1, lng: 1 });
        const payload = await err;
        expect(payload.message).toMatch(/supervisors/i);

        parent.close();
    });
});
