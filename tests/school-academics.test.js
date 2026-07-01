import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../server/app.js';
import { makeSchool, makeUser, tokenFor } from './helpers.js';

let token, school;

beforeEach(async () => {
    school = await makeSchool();
    const admin = await makeUser({ school, role: 'school_admin' });
    token = tokenFor(admin);
});

const auth = (req) => req.set('Authorization', `Bearer ${token}`);

describe('academic years', () => {
    it('creates and lists academic years', async () => {
        const create = await auth(request(app).post('/api/school/academic-years'))
            .send({ name: '2026-2027', startDate: '2026-09-01', endDate: '2027-06-30', isActive: true });
        expect(create.status).toBe(201);
        expect(create.body.name).toBe('2026-2027');

        const list = await auth(request(app).get('/api/school/academic-years'));
        expect(list.status).toBe(200);
        expect(list.body.some((y) => y.name === '2026-2027')).toBe(true);
    });

    it('rejects an incomplete academic year with 400', async () => {
        const res = await auth(request(app).post('/api/school/academic-years')).send({ name: 'no dates' });
        expect(res.status).toBe(400);
    });
});

describe('classrooms', () => {
    it('creates and lists classrooms under a year', async () => {
        const year = await auth(request(app).post('/api/school/academic-years'))
            .send({ name: 'Y', startDate: '2026-09-01', endDate: '2027-06-30' });

        const create = await auth(request(app).post('/api/school/classrooms'))
            .send({ academicYearId: year.body._id, name: 'Grade 1-A' });
        expect(create.status).toBe(201);
        expect(create.body.name).toBe('Grade 1-A');

        const list = await auth(request(app).get(`/api/school/classrooms?academicYearId=${year.body._id}`));
        expect(list.status).toBe(200);
        expect(list.body.length).toBe(1);
    });

    it('rejects a classroom missing required fields (400)', async () => {
        const res = await auth(request(app).post('/api/school/classrooms')).send({ name: 'orphan' });
        expect(res.status).toBe(400);
    });
});

describe('schedule chain + attendance report', () => {
    it('builds a full schedule and reads it back', async () => {
        const year = await auth(request(app).post('/api/school/academic-years'))
            .send({ name: 'Y', startDate: '2026-09-01', endDate: '2027-06-30' });
        const classroom = await auth(request(app).post('/api/school/classrooms'))
            .send({ academicYearId: year.body._id, name: 'C1' });
        const subject = await auth(request(app).post('/api/school/subjects')).send({ title: 'Science' });
        const teacher = await makeUser({ school, role: 'teacher' });

        const sched = await auth(request(app).post('/api/school/schedule')).send({
            teacherId: teacher._id,
            classroomId: classroom.body._id,
            subjectId: subject.body._id,
            dayOfWeek: 2,
            startTime: '10:00',
            endTime: '11:00',
            room: 'R1',
        });
        expect(sched.status).toBe(201);

        const list = await auth(request(app).get(`/api/school/schedule?classroomId=${classroom.body._id}`));
        expect(list.status).toBe(200);
        expect(list.body.length).toBe(1);
    });

    it('rejects a schedule with an invalid teacher (400)', async () => {
        const year = await auth(request(app).post('/api/school/academic-years'))
            .send({ name: 'Y', startDate: '2026-09-01', endDate: '2027-06-30' });
        const classroom = await auth(request(app).post('/api/school/classrooms'))
            .send({ academicYearId: year.body._id, name: 'C1' });
        const subject = await auth(request(app).post('/api/school/subjects')).send({ title: 'Art' });
        const student = await makeUser({ school, role: 'student' }); // not a teacher

        const res = await auth(request(app).post('/api/school/schedule')).send({
            teacherId: student._id, classroomId: classroom.body._id, subjectId: subject.body._id,
            dayOfWeek: 1, startTime: '08:00', endTime: '09:00',
        });
        expect(res.status).toBe(400);
    });

    it('returns an attendance report (possibly empty)', async () => {
        const res = await auth(request(app).get('/api/school/reports/attendance'));
        expect(res.status).toBe(200);
        expect(Array.isArray(res.body)).toBe(true);
    });
});

describe('user & subject updates', () => {
    it('PATCH /users/:id updates a user', async () => {
        const target = await makeUser({ school, role: 'student', name: 'Before' });
        const res = await auth(request(app).patch(`/api/school/users/${target._id}`)).send({ name: 'After', isActive: false });
        expect(res.status).toBe(200);
        expect(res.body.name).toBe('After');
        expect(res.body.isActive).toBe(false);
    });

    it('PATCH /subjects/:id updates a subject', async () => {
        const subject = await auth(request(app).post('/api/school/subjects')).send({ title: 'History' });
        const res = await auth(request(app).patch(`/api/school/subjects/${subject.body._id}`)).send({ description: 'Updated' });
        expect(res.status).toBe(200);
        expect(res.body.description).toBe('Updated');
    });

    it('POST /enrollments enrolls a student', async () => {
        const year = await auth(request(app).post('/api/school/academic-years'))
            .send({ name: 'Y', startDate: '2026-09-01', endDate: '2027-06-30' });
        const classroom = await auth(request(app).post('/api/school/classrooms'))
            .send({ academicYearId: year.body._id, name: 'C1' });
        const student = await makeUser({ school, role: 'student' });

        const res = await auth(request(app).post('/api/school/enrollments')).send({
            studentId: student._id, classroomId: classroom.body._id, academicYearId: year.body._id,
        });
        expect(res.status).toBe(200);
        expect(String(res.body.studentId)).toBe(String(student._id));
    });
});
