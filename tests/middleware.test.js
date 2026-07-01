import { describe, it, expect } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../server/app.js';
import { makeSchool, makeUser, tokenFor } from './helpers.js';

describe('auth + role middleware', () => {
    it('rejects a protected route with no token (401)', async () => {
        const res = await request(app).get('/api/school/users');
        expect(res.status).toBe(401);
        expect(res.body.message).toMatch(/no token/i);
    });

    it('rejects a malformed/invalid token (401)', async () => {
        const res = await request(app)
            .get('/api/school/users')
            .set('Authorization', 'Bearer not-a-real-token');
        expect(res.status).toBe(401);
        expect(res.body.message).toMatch(/token failed/i);
    });

    it('rejects a token for a deleted/unknown user (401)', async () => {
        const ghost = jwt.sign(
            { id: '5f9f1b9b9b9b9b9b9b9b9b9b', schoolId: null, role: 'school_admin' },
            process.env.JWT_SECRET,
            { expiresIn: '15m' },
        );
        const res = await request(app).get('/api/school/users').set('Authorization', `Bearer ${ghost}`);
        expect(res.status).toBe(401);
        expect(res.body.message).toMatch(/user not found/i);
    });

    it('blocks a wrong-role user with 403 (allowRoles)', async () => {
        const school = await makeSchool();
        const student = await makeUser({ school, role: 'student' });
        const res = await request(app)
            .get('/api/school/users')
            .set('Authorization', `Bearer ${tokenFor(student)}`);
        expect(res.status).toBe(403);
        expect(res.body.message).toMatch(/insufficient permissions/i);
    });

    it('blocks a deactivated account with 403', async () => {
        const school = await makeSchool();
        const admin = await makeUser({ school, role: 'school_admin', isActive: false });
        const res = await request(app)
            .get('/api/school/users')
            .set('Authorization', `Bearer ${tokenFor(admin)}`);
        expect(res.status).toBe(403);
        expect(res.body.message).toMatch(/deactivated/i);
    });
});
