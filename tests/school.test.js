import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../server/app.js';
import { makeSchool, makeUser, tokenFor } from './helpers.js';
import User from '../server/models/User.js';

async function adminContext() {
    const school = await makeSchool();
    const admin = await makeUser({ school, role: 'school_admin' });
    return { school, admin, token: tokenFor(admin) };
}

describe('GET /api/school/users — pagination (opt-in, backward compatible)', () => {
    it('returns a raw array when no page/limit is given', async () => {
        const { school, token } = await adminContext();
        for (let i = 0; i < 3; i++) await makeUser({ school, role: 'student' });

        const res = await request(app).get('/api/school/users').set('Authorization', `Bearer ${token}`);
        expect(res.status).toBe(200);
        expect(Array.isArray(res.body)).toBe(true);
        // admin + 3 students
        expect(res.body.length).toBe(4);
        // passwords are never leaked
        expect(res.body[0].password).toBeUndefined();
    });

    it('returns the {items,total,page,limit,pages} envelope when paginated', async () => {
        const { school, token } = await adminContext();
        for (let i = 0; i < 12; i++) await makeUser({ school, role: 'student' });

        const res = await request(app)
            .get('/api/school/users?page=1&limit=5')
            .set('Authorization', `Bearer ${token}`);
        expect(res.status).toBe(200);
        expect(Array.isArray(res.body)).toBe(false);
        expect(res.body.items).toHaveLength(5);
        expect(res.body.page).toBe(1);
        expect(res.body.limit).toBe(5);
        // 12 students + 1 admin = 13 total
        expect(res.body.total).toBe(13);
        expect(res.body.pages).toBe(3);
        expect(res.body.items[0].password).toBeUndefined();
    });

    it('filters by role via ?role=', async () => {
        const { school, token } = await adminContext();
        await makeUser({ school, role: 'teacher' });
        await makeUser({ school, role: 'student' });

        const res = await request(app).get('/api/school/users?role=teacher').set('Authorization', `Bearer ${token}`);
        expect(res.status).toBe(200);
        expect(res.body.every((u) => u.role === 'teacher')).toBe(true);
    });
});

describe('school users CRUD + soft delete', () => {
    it('creates a user via POST /api/school/users', async () => {
        const { token } = await adminContext();
        const res = await request(app)
            .post('/api/school/users')
            .set('Authorization', `Bearer ${token}`)
            .send({ name: 'T One', email: 'teach1@test.io', password: 'Pass123!', role: 'teacher' });
        expect(res.status).toBe(201);
        expect(res.body.email).toBe('teach1@test.io');
    });

    it('soft-deletes a user (hidden from lists, still in DB)', async () => {
        const { school, token } = await adminContext();
        const victim = await makeUser({ school, role: 'student' });

        const del = await request(app)
            .delete(`/api/school/users/${victim._id}`)
            .set('Authorization', `Bearer ${token}`);
        expect(del.status).toBe(200);
        expect(del.body.message).toMatch(/removed/i);

        // no longer visible in the list
        const list = await request(app).get('/api/school/users').set('Authorization', `Bearer ${token}`);
        const ids = list.body.map((u) => String(u._id));
        expect(ids).not.toContain(String(victim._id));

        // but still physically present (soft, not hard, delete)
        const stillThere = await User.findOne({ _id: victim._id }).setOptions({ withDeleted: true });
        expect(stillThere).not.toBeNull();
        expect(stillThere.isDeleted).toBe(true);
    });

    it('returns 404 when deleting a non-existent user', async () => {
        const { token } = await adminContext();
        const res = await request(app)
            .delete('/api/school/users/5f9f1b9b9b9b9b9b9b9b9b9b')
            .set('Authorization', `Bearer ${token}`);
        expect(res.status).toBe(404);
    });

    it('enforces tenant isolation: cannot see another school\'s users', async () => {
        const { token } = await adminContext();
        const otherSchool = await makeSchool();
        await makeUser({ school: otherSchool, role: 'student', email: 'foreign@test.io' });

        const res = await request(app).get('/api/school/users').set('Authorization', `Bearer ${token}`);
        const emails = res.body.map((u) => u.email);
        expect(emails).not.toContain('foreign@test.io');
    });
});

describe('school subjects', () => {
    it('creates, lists and soft-deletes a subject', async () => {
        const { token } = await adminContext();
        const create = await request(app)
            .post('/api/school/subjects')
            .set('Authorization', `Bearer ${token}`)
            .send({ title: 'Mathematics', description: 'Algebra & more' });
        expect(create.status).toBe(201);
        const id = create.body._id;

        const list = await request(app).get('/api/school/subjects').set('Authorization', `Bearer ${token}`);
        expect(list.body.some((s) => String(s._id) === String(id))).toBe(true);

        const del = await request(app).delete(`/api/school/subjects/${id}`).set('Authorization', `Bearer ${token}`);
        expect(del.status).toBe(200);

        const after = await request(app).get('/api/school/subjects').set('Authorization', `Bearer ${token}`);
        expect(after.body.some((s) => String(s._id) === String(id))).toBe(false);
    });
});
