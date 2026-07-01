import { describe, it, expect } from 'vitest';
import { makeSchool, makeUser } from './helpers.js';
import User from '../server/models/User.js';

// Plugin contract: isDeleted/deletedAt fields, default-hidden reads, softDelete(),
// restore(), findDeleted(), and the withDeleted escape hatch.
describe('soft-delete plugin', () => {
    it('adds isDeleted / deletedAt to schemas', () => {
        expect(User.schema.path('isDeleted')).toBeTruthy();
        expect(User.schema.path('deletedAt')).toBeTruthy();
    });

    it('hides soft-deleted docs from normal reads but keeps them in the DB', async () => {
        const school = await makeSchool();
        const u = await makeUser({ school, role: 'teacher' });

        await u.softDelete();
        expect(u.isDeleted).toBe(true);
        expect(u.deletedAt).toBeInstanceOf(Date);

        // Default query no longer returns it.
        const visible = await User.findById(u._id);
        expect(visible).toBeNull();

        // But it still physically exists (escape hatch).
        const withDeleted = await User.findOne({ _id: u._id }).setOptions({ withDeleted: true });
        expect(withDeleted).not.toBeNull();
        expect(withDeleted.isDeleted).toBe(true);
    });

    it('findDeleted() returns only soft-deleted docs', async () => {
        const school = await makeSchool();
        const alive = await makeUser({ school, role: 'teacher' });
        const dead = await makeUser({ school, role: 'teacher' });
        await dead.softDelete();

        const deleted = await User.findDeleted({});
        const ids = deleted.map((d) => String(d._id));
        expect(ids).toContain(String(dead._id));
        expect(ids).not.toContain(String(alive._id));
    });

    it('restore() brings a doc back into normal reads', async () => {
        const school = await makeSchool();
        const u = await makeUser({ school, role: 'teacher' });
        await u.softDelete();
        await u.restore();

        const back = await User.findById(u._id);
        expect(back).not.toBeNull();
        expect(back.isDeleted).toBe(false);
    });

    it('excludes soft-deleted docs from countDocuments', async () => {
        const school = await makeSchool();
        const a = await makeUser({ school, role: 'student' });
        await makeUser({ school, role: 'student' });
        await a.softDelete();

        const count = await User.countDocuments({ schoolId: school._id, role: 'student' });
        expect(count).toBe(1);
    });
});
