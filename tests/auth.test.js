import { describe, it, expect } from 'vitest';
import crypto from 'crypto';
import request from 'supertest';
import app from '../server/app.js';
import { makeSchool, makeUser, tokenFor } from './helpers.js';
import User from '../server/models/User.js';

const sha256 = (raw) => crypto.createHash('sha256').update(raw).digest('hex');

describe('POST /api/auth/login', () => {
    it('logs in a school user and returns access + refresh tokens', async () => {
        const school = await makeSchool();
        await makeUser({ school, role: 'school_admin', email: 'a@test.io', password: 'Secret123!' });

        const res = await request(app).post('/api/auth/login').send({ email: 'a@test.io', password: 'Secret123!' });
        expect(res.status).toBe(200);
        expect(res.body.token).toBeTruthy();
        expect(res.body.refreshToken).toBeTruthy();
        expect(res.body.role).toBe('school_admin');
    });

    it('logs in a super_admin (no subdomain, no schoolId)', async () => {
        await makeUser({ school: null, role: 'super_admin', email: 'root@test.io', password: 'Root123!' });
        const res = await request(app).post('/api/auth/login').send({ email: 'root@test.io', password: 'Root123!' });
        expect(res.status).toBe(200);
        expect(res.body.role).toBe('super_admin');
        expect(res.body.schoolId).toBeNull();
    });

    it('rejects wrong password with 401', async () => {
        const school = await makeSchool();
        await makeUser({ school, role: 'teacher', email: 't@test.io', password: 'Right123!' });
        const res = await request(app).post('/api/auth/login').send({ email: 't@test.io', password: 'WRONG' });
        expect(res.status).toBe(401);
        expect(res.body.message).toMatch(/invalid credentials/i);
    });

    it('rejects an invalid body with a structured 400 (not 500)', async () => {
        const res = await request(app).post('/api/auth/login').send({ email: 'not-an-email' });
        expect(res.status).toBe(400);
        expect(res.body.message).toMatch(/validation failed/i);
        expect(res.body.errors).toBeTruthy();
    });

    it('blocks a deactivated account with 403', async () => {
        const school = await makeSchool();
        await makeUser({ school, role: 'teacher', email: 'off@test.io', password: 'Pass123!', isActive: false });
        const res = await request(app).post('/api/auth/login').send({ email: 'off@test.io', password: 'Pass123!' });
        expect(res.status).toBe(403);
    });
});

describe('register / me / school (protected)', () => {
    it('school_admin registers a user into their own school', async () => {
        const school = await makeSchool();
        const admin = await makeUser({ school, role: 'school_admin' });
        const res = await request(app)
            .post('/api/auth/register')
            .set('Authorization', `Bearer ${tokenFor(admin)}`)
            .send({ name: 'New Student', email: 'stu@test.io', password: 'Stud123!', role: 'student' });
        expect(res.status).toBe(201);
        expect(res.body.email).toBe('stu@test.io');
        expect(String(res.body.schoolId)).toBe(String(school._id));

        // new sign-ups start unverified
        const created = await User.findOne({ email: 'stu@test.io' }).setOptions({ withDeleted: true });
        expect(created.isVerified).toBe(false);
    });

    it('GET /api/auth/me returns the current user', async () => {
        const school = await makeSchool();
        const admin = await makeUser({ school, role: 'school_admin', email: 'me@test.io' });
        const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${tokenFor(admin)}`);
        expect(res.status).toBe(200);
        expect(res.body.email).toBe('me@test.io');
    });

    it('GET /api/auth/school returns the user\'s school', async () => {
        const school = await makeSchool();
        const admin = await makeUser({ school, role: 'school_admin' });
        const res = await request(app).get('/api/auth/school').set('Authorization', `Bearer ${tokenFor(admin)}`);
        expect(res.status).toBe(200);
        expect(String(res.body._id)).toBe(String(school._id));
    });
});

describe('refresh-token rotation & logout', () => {
    it('rotates the refresh token and invalidates the old one', async () => {
        const school = await makeSchool();
        await makeUser({ school, role: 'teacher', email: 'r@test.io', password: 'Pass123!' });
        const login = await request(app).post('/api/auth/login').send({ email: 'r@test.io', password: 'Pass123!' });
        const oldRefresh = login.body.refreshToken;

        const refreshed = await request(app).post('/api/auth/refresh').send({ refreshToken: oldRefresh });
        expect(refreshed.status).toBe(200);
        expect(refreshed.body.token).toBeTruthy();
        expect(refreshed.body.refreshToken).toBeTruthy();

        // old token can no longer be used (rotation)
        const reuse = await request(app).post('/api/auth/refresh').send({ refreshToken: oldRefresh });
        expect(reuse.status).toBe(401);
    });

    it('logout revokes the refresh token', async () => {
        const school = await makeSchool();
        await makeUser({ school, role: 'teacher', email: 'lo@test.io', password: 'Pass123!' });
        const login = await request(app).post('/api/auth/login').send({ email: 'lo@test.io', password: 'Pass123!' });

        const out = await request(app).post('/api/auth/logout').send({ refreshToken: login.body.refreshToken });
        expect(out.status).toBe(200);
        const reuse = await request(app).post('/api/auth/refresh').send({ refreshToken: login.body.refreshToken });
        expect(reuse.status).toBe(401);
    });
});

describe('forgot / reset password & verify email', () => {
    it('forgot-password always returns 200 (no account enumeration)', async () => {
        const res = await request(app).post('/api/auth/forgot-password').send({ email: 'nobody@test.io' });
        expect(res.status).toBe(200);
        expect(res.body.message).toMatch(/if that email exists/i);
    });

    it('resets the password with a valid token and lets the user log in', async () => {
        const school = await makeSchool();
        const user = await makeUser({ school, role: 'teacher', email: 'reset@test.io', password: 'OldPass123!' });
        const raw = 'known-reset-token-123';
        user.resetPasswordToken = sha256(raw);
        user.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000);
        await user.save();

        const reset = await request(app).post('/api/auth/reset-password').send({ token: raw, password: 'NewPass123!' });
        expect(reset.status).toBe(200);

        const login = await request(app).post('/api/auth/login').send({ email: 'reset@test.io', password: 'NewPass123!' });
        expect(login.status).toBe(200);
    });

    it('rejects an expired/invalid reset token with 400', async () => {
        const res = await request(app).post('/api/auth/reset-password').send({ token: 'bogus', password: 'Whatever123!' });
        expect(res.status).toBe(400);
    });

    it('verifies email with a valid token', async () => {
        const school = await makeSchool();
        const user = await makeUser({ school, role: 'student', email: 'v@test.io', isVerified: false, verifyToken: 'verify-me' });
        const res = await request(app).post('/api/auth/verify-email').send({ token: 'verify-me' });
        expect(res.status).toBe(200);
        const after = await User.findById(user._id);
        expect(after.isVerified).toBe(true);
    });
});
