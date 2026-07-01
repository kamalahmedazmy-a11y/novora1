import { describe, it, expect } from 'vitest';
import { paginate, isPaginated } from '../server/utils/paginate.js';
import { makeSchool, makeUser } from './helpers.js';
import User from '../server/models/User.js';

describe('paginate util', () => {
    it('isPaginated reflects presence of page/limit', () => {
        expect(isPaginated({})).toBe(false);
        expect(isPaginated({ page: '1' })).toBe(true);
        expect(isPaginated({ limit: '10' })).toBe(true);
    });

    it('returns the {items,total,page,limit,pages} envelope', async () => {
        const school = await makeSchool();
        for (let i = 0; i < 25; i++) await makeUser({ school, role: 'student' });

        const res = await paginate(User, { schoolId: school._id, role: 'student' }, { page: '2', limit: '10' });
        expect(res.total).toBe(25);
        expect(res.page).toBe(2);
        expect(res.limit).toBe(10);
        expect(res.pages).toBe(3);
        expect(res.items).toHaveLength(10);
    });

    it('clamps limit to maxLimit and defaults a bad page to 1', async () => {
        const school = await makeSchool();
        for (let i = 0; i < 5; i++) await makeUser({ school, role: 'student' });

        const res = await paginate(User, { schoolId: school._id }, { page: 'abc', limit: '9999' }, { maxLimit: 50 });
        expect(res.page).toBe(1);
        expect(res.limit).toBe(50);
    });
});
