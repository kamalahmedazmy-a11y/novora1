import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../server/app.js';
import { makeSchool, makeUser, tokenFor, hash } from './helpers.js';
import User from '../server/models/User.js';

// Phase 1 gate (task 1.2): a 2000-row list must return a single page quickly,
// not the whole collection. (In-memory Mongo is slower than production, so the
// threshold is generous; the real assertion is "one page, not 2000".)
describe('pagination performance', () => {
    it('returns a single page from a 2000-user school', async () => {
        const school = await makeSchool();
        const admin = await makeUser({ school, role: 'school_admin' });
        const token = tokenFor(admin);

        const pw = hash('x'); // hash once; bulk users share it (perf seed only)
        const bulk = [];
        for (let i = 0; i < 2000; i++) {
            bulk.push({ schoolId: school._id, name: `Student ${i}`, email: `bulk-${i}@perf.io`, password: pw, role: 'student', isVerified: true });
        }
        await User.insertMany(bulk);

        const t0 = Date.now();
        const res = await request(app)
            .get('/api/school/users?page=1&limit=50')
            .set('Authorization', `Bearer ${token}`);
        const ms = Date.now() - t0;

        expect(res.status).toBe(200);
        expect(res.body.items).toHaveLength(50);
        expect(res.body.total).toBe(2001); // 2000 students + admin
        expect(res.body.pages).toBe(Math.ceil(2001 / 50));
        // Must not have streamed all 2001 rows.
        expect(res.body.items.length).toBeLessThan(100);
        // eslint-disable-next-line no-console
        console.log(`[perf] paginated 2000-user list returned in ${ms}ms`);
        expect(ms).toBeLessThan(1500);
    }, 60000);
});
