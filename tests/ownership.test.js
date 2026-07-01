import { describe, it, expect, vi } from 'vitest';
import { requireScheduleOwnership, requireEnrollment } from '../server/middleware/ownershipMiddleware.js';
import { makeSchool, makeUser } from './helpers.js';
import Schedule from '../server/models/Schedule.js';
import Enrollment from '../server/models/Enrollment.js';
import mongoose from 'mongoose';

const mockRes = () => {
    const res = {};
    res.status = vi.fn().mockReturnValue(res);
    res.json = vi.fn().mockReturnValue(res);
    return res;
};

describe('requireScheduleOwnership', () => {
    it('400 when no classroomId is supplied', async () => {
        const req = { params: {}, body: {}, query: {}, user: { role: 'teacher' } };
        const res = mockRes();
        const next = vi.fn();
        await requireScheduleOwnership(req, res, next);
        expect(res.status).toHaveBeenCalledWith(400);
        expect(next).not.toHaveBeenCalled();
    });

    it('school_admin bypasses the check', async () => {
        const req = { params: { classroomId: new mongoose.Types.ObjectId().toString() }, body: {}, query: {}, user: { role: 'school_admin' } };
        const res = mockRes();
        const next = vi.fn();
        await requireScheduleOwnership(req, res, next);
        expect(next).toHaveBeenCalled();
    });

    it('non-teacher, non-admin is denied (403)', async () => {
        const req = { params: { classroomId: new mongoose.Types.ObjectId().toString() }, body: {}, query: {}, user: { role: 'parent' } };
        const res = mockRes();
        const next = vi.fn();
        await requireScheduleOwnership(req, res, next);
        expect(res.status).toHaveBeenCalledWith(403);
    });

    it('teacher without an assignment is denied; with one passes', async () => {
        const school = await makeSchool();
        const teacher = await makeUser({ school, role: 'teacher' });
        const classroomId = new mongoose.Types.ObjectId();
        const baseReq = { params: { classroomId: classroomId.toString() }, body: {}, query: {}, user: { role: 'teacher', _id: teacher._id, schoolId: school._id } };

        const denyRes = mockRes();
        const denyNext = vi.fn();
        await requireScheduleOwnership({ ...baseReq }, denyRes, denyNext);
        expect(denyRes.status).toHaveBeenCalledWith(403);

        await Schedule.create({ schoolId: school._id, teacherId: teacher._id, classroomId, subjectId: new mongoose.Types.ObjectId(), dayOfWeek: 1, startTime: '08:00', endTime: '09:00' });
        const okRes = mockRes();
        const okNext = vi.fn();
        await requireScheduleOwnership({ ...baseReq }, okRes, okNext);
        expect(okNext).toHaveBeenCalled();
    });
});

describe('requireEnrollment', () => {
    it('non-student passes through', async () => {
        const req = { user: { role: 'teacher' } };
        const res = mockRes();
        const next = vi.fn();
        await requireEnrollment(req, res, next);
        expect(next).toHaveBeenCalled();
    });

    it('student without active enrollment is denied (403)', async () => {
        const school = await makeSchool();
        const student = await makeUser({ school, role: 'student' });
        const req = { user: { role: 'student', _id: student._id, schoolId: school._id } };
        const res = mockRes();
        const next = vi.fn();
        await requireEnrollment(req, res, next);
        expect(res.status).toHaveBeenCalledWith(403);
    });

    it('enrolled student passes and gets req.classroomId', async () => {
        const school = await makeSchool();
        const student = await makeUser({ school, role: 'student' });
        const classroomId = new mongoose.Types.ObjectId();
        await Enrollment.create({ schoolId: school._id, studentId: student._id, classroomId, academicYearId: new mongoose.Types.ObjectId(), status: 'active' });

        const req = { user: { role: 'student', _id: student._id, schoolId: school._id } };
        const res = mockRes();
        const next = vi.fn();
        await requireEnrollment(req, res, next);
        expect(next).toHaveBeenCalled();
        expect(String(req.classroomId)).toBe(String(classroomId));
    });
});
