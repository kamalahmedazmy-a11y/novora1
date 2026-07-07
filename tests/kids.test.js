import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import app from '../server/app.js';
import { makeSchool, makeUser, tokenFor } from './helpers.js';
import AcademicYear from '../server/models/AcademicYear.js';
import Classroom from '../server/models/Classroom.js';
import Subject from '../server/models/Subject.js';
import Chapter from '../server/models/Chapter.js';
import Enrollment from '../server/models/Enrollment.js';
import Schedule from '../server/models/Schedule.js';
import StarEvent from '../server/models/StarEvent.js';

let school, year;

beforeEach(async () => {
    school = await makeSchool();
    year = await AcademicYear.create({
        schoolId: school._id, name: '2026-2027', startDate: '2026-09-01', endDate: '2027-06-30',
    });
});

const makeKidsClassroom = (overrides = {}) =>
    Classroom.create({ schoolId: school._id, academicYearId: year._id, name: 'KG-A', gradeLevel: 'KG', ...overrides });

const makeKidsSubject = () =>
    Subject.create({ schoolId: school._id, title: 'Math (Kids)', isKidsSubject: true, isActive: true });

const makeKidsChapters = (subject) => Promise.all([
    Chapter.create({
        subjectId: subject._id, id: 1, title: 'Addition', description: 'd', order: 1, contentType: 'interactive',
        content: JSON.stringify({ version: 1, activityType: 'addition', instructions: { en: 'a', ar: 'b' }, config: {} }),
    }),
    Chapter.create({
        subjectId: subject._id, id: 2, title: 'Subtraction', description: 'd', order: 2, contentType: 'interactive',
        content: JSON.stringify({ version: 1, activityType: 'subtraction', instructions: { en: 'a', ar: 'b' }, config: {} }),
    }),
]);

const enroll = (student, classroom, status = 'active') =>
    Enrollment.create({ schoolId: school._id, studentId: student._id, classroomId: classroom._id, academicYearId: year._id, status });

// Sets up a fully eligible KG student: classroom + enrollment + token.
const setupKidsStudent = async () => {
    const classroom = await makeKidsClassroom();
    const student = await makeUser({ school, role: 'student' });
    await enroll(student, classroom);
    return { classroom, student, token: tokenFor(student) };
};

const auth = (req, token) => req.set('Authorization', `Bearer ${token}`);

describe('requireKidsEligible gating', () => {
    it('403s a student whose classroom is not KG-2', async () => {
        const classroom = await Classroom.create({ schoolId: school._id, academicYearId: year._id, name: 'Grade 6-A', gradeLevel: '6' });
        const student = await makeUser({ school, role: 'student' });
        await enroll(student, classroom);
        const token = tokenFor(student);

        const res = await auth(request(app).get('/api/kids/subjects'), token);
        expect(res.status).toBe(403);
    });

    it('403s a student with no active enrollment', async () => {
        const student = await makeUser({ school, role: 'student' });
        const token = tokenFor(student);
        const res = await auth(request(app).get('/api/kids/subjects'), token);
        expect(res.status).toBe(403);
    });

    it('allows a KG-2 enrolled student through', async () => {
        const { token } = await setupKidsStudent();
        const res = await auth(request(app).get('/api/kids/subjects'), token);
        expect(res.status).toBe(200);
    });
});

describe('GET /api/kids/subjects', () => {
    it('returns kids subjects with progress + star totals', async () => {
        const { token, student } = await setupKidsStudent();
        const subject = await makeKidsSubject();
        const [ch1] = await makeKidsChapters(subject);
        await Subject.create({ schoolId: school._id, title: 'Not Kids', isKidsSubject: false });

        await StarEvent.create({
            schoolId: school._id, userId: student._id, classroomId: (await Enrollment.findOne({ studentId: student._id })).classroomId,
            subjectId: subject._id, chapterId: ch1._id, amount: 5, source: 'lesson_step',
        });

        const res = await auth(request(app).get('/api/kids/subjects'), token);
        expect(res.status).toBe(200);
        expect(res.body.length).toBe(1); // only the kids subject
        expect(res.body[0].title).toBe('Math (Kids)');
        expect(res.body[0].totalChapters).toBe(2);
        expect(res.body[0].completedChapters).toBe(0);
        expect(res.body[0].starsEarned).toBe(5);
    });
});

describe('GET /api/kids/stars/me', () => {
    it('returns 0/0 with no stars yet', async () => {
        const { token } = await setupKidsStudent();
        const res = await auth(request(app).get('/api/kids/stars/me'), token);
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ total: 0, weekly: 0 });
    });

    it('sums star events for the student', async () => {
        const { token, student, classroom } = await setupKidsStudent();
        await StarEvent.create({ schoolId: school._id, userId: student._id, classroomId: classroom._id, amount: 3, source: 'teacher_grant' });
        await StarEvent.create({ schoolId: school._id, userId: student._id, classroomId: classroom._id, amount: 7, source: 'lesson_step' });

        const res = await auth(request(app).get('/api/kids/stars/me'), token);
        expect(res.status).toBe(200);
        expect(res.body.total).toBe(10);
        expect(res.body.weekly).toBe(10);
    });
});

describe('POST /api/kids/avatar', () => {
    it('accepts a valid avatar id', async () => {
        const { token } = await setupKidsStudent();
        const res = await auth(request(app).post('/api/kids/avatar'), token).send({ avatarId: 'robot' });
        expect(res.status).toBe(200);
        expect(res.body.avatarId).toBe('robot');
    });

    it('rejects an unknown avatar id (400)', async () => {
        const { token } = await setupKidsStudent();
        const res = await auth(request(app).post('/api/kids/avatar'), token).send({ avatarId: 'dragon' });
        expect(res.status).toBe(400);
    });
});

describe('lesson star + complete', () => {
    it('POST /lessons/:chapterId/star awards at least 1 star', async () => {
        const { token } = await setupKidsStudent();
        const subject = await makeKidsSubject();
        const [ch1] = await makeKidsChapters(subject);

        const res = await auth(request(app).post(`/api/kids/lessons/${ch1._id}/star`), token)
            .send({ amount: 1, activityType: 'addition', stepIndex: 0 });
        expect(res.status).toBe(200);
        expect(res.body.total).toBe(1);
    });

    it('404s star for a chapter outside a Kids subject', async () => {
        const { token } = await setupKidsStudent();
        const nonKidsSubject = await Subject.create({ schoolId: school._id, title: 'Grown-up Math', isKidsSubject: false });
        const chapter = await Chapter.create({ subjectId: nonKidsSubject._id, id: 1, title: 'X', description: 'd', content: 'c' });

        const res = await auth(request(app).post(`/api/kids/lessons/${chapter._id}/star`), token).send({ amount: 1 });
        expect(res.status).toBe(404);
    });

    it('POST /lessons/:chapterId/complete marks progress + grants bonus stars', async () => {
        const { token, student } = await setupKidsStudent();
        const subject = await makeKidsSubject();
        const [ch1] = await makeKidsChapters(subject);

        const res = await auth(request(app).post(`/api/kids/lessons/${ch1._id}/complete`), token);
        expect(res.status).toBe(200);
        expect(res.body.bonus).toBe(10);
        expect(res.body.total).toBe(10);

        const events = await StarEvent.find({ userId: student._id });
        expect(events.some(e => e.source === 'lesson_complete')).toBe(true);
    });
});

describe('GET /api/kids/leaderboard', () => {
    it('school_admin can view any classroom leaderboard', async () => {
        const { classroom } = await setupKidsStudent();
        const admin = await makeUser({ school, role: 'school_admin' });
        const res = await auth(request(app).get(`/api/kids/leaderboard?classroomId=${classroom._id}`), tokenFor(admin));
        expect(res.status).toBe(200);
        expect(Array.isArray(res.body.rankings)).toBe(true);
    });

    it('teacher scheduled in the classroom can view it', async () => {
        const { classroom } = await setupKidsStudent();
        const teacher = await makeUser({ school, role: 'teacher' });
        const subject = await makeKidsSubject();
        await Schedule.create({
            schoolId: school._id, teacherId: teacher._id, classroomId: classroom._id, subjectId: subject._id,
            dayOfWeek: 1, startTime: '08:00', endTime: '09:00',
        });

        const res = await auth(request(app).get(`/api/kids/leaderboard?classroomId=${classroom._id}`), tokenFor(teacher));
        expect(res.status).toBe(200);
    });

    it('unassigned teacher is denied (403)', async () => {
        const { classroom } = await setupKidsStudent();
        const teacher = await makeUser({ school, role: 'teacher' });
        const res = await auth(request(app).get(`/api/kids/leaderboard?classroomId=${classroom._id}`), tokenFor(teacher));
        expect(res.status).toBe(403);
    });

    it('parent of an enrolled student can view it', async () => {
        const { classroom, student } = await setupKidsStudent();
        const parent = await makeUser({ school, role: 'parent', parentOf: [student._id] });
        const res = await auth(request(app).get(`/api/kids/leaderboard?classroomId=${classroom._id}`), tokenFor(parent));
        expect(res.status).toBe(200);
    });

    it('unrelated parent is denied (403)', async () => {
        const { classroom } = await setupKidsStudent();
        const otherStudent = await makeUser({ school, role: 'student' });
        const parent = await makeUser({ school, role: 'parent', parentOf: [otherStudent._id] });
        const res = await auth(request(app).get(`/api/kids/leaderboard?classroomId=${classroom._id}`), tokenFor(parent));
        expect(res.status).toBe(403);
    });

    it('ranks students by total stars, marking the top student', async () => {
        const classroom = await makeKidsClassroom();
        const s1 = await makeUser({ school, role: 'student', name: 'Low' });
        const s2 = await makeUser({ school, role: 'student', name: 'High' });
        await enroll(s1, classroom);
        await enroll(s2, classroom);
        await StarEvent.create({ schoolId: school._id, userId: s1._id, classroomId: classroom._id, amount: 3, source: 'teacher_grant' });
        await StarEvent.create({ schoolId: school._id, userId: s2._id, classroomId: classroom._id, amount: 9, source: 'teacher_grant' });

        const admin = await makeUser({ school, role: 'school_admin' });
        const res = await auth(request(app).get(`/api/kids/leaderboard?classroomId=${classroom._id}`), tokenFor(admin));
        expect(res.status).toBe(200);
        expect(res.body.rankings[0].name).toBe('High');
        expect(res.body.rankings[0].isTop).toBe(true);
        expect(res.body.rankings[1].isTop).toBe(false);
    });

    it('400s with an invalid classroomId', async () => {
        const admin = await makeUser({ school, role: 'school_admin' });
        const res = await auth(request(app).get('/api/kids/leaderboard?classroomId=not-an-id'), tokenFor(admin));
        expect(res.status).toBe(400);
    });
});

describe('POST /api/kids/teacher/grant-stars', () => {
    it('grants stars to one student', async () => {
        const { classroom, student } = await setupKidsStudent();
        const teacher = await makeUser({ school, role: 'teacher' });
        const subject = await makeKidsSubject();
        await Schedule.create({
            schoolId: school._id, teacherId: teacher._id, classroomId: classroom._id, subjectId: subject._id,
            dayOfWeek: 1, startTime: '08:00', endTime: '09:00',
        });

        const res = await auth(request(app).post('/api/kids/teacher/grant-stars'), tokenFor(teacher))
            .send({ classroomId: classroom._id.toString(), studentId: student._id.toString(), amount: 5, note: 'Great job' });
        expect(res.status).toBe(200);
        expect(res.body.count).toBe(1);

        const events = await StarEvent.find({ userId: student._id, source: 'teacher_grant' });
        expect(events.length).toBe(1);
        expect(events[0].amount).toBe(5);
    });

    it('grants stars to the whole classroom when no studentId is given', async () => {
        const classroom = await makeKidsClassroom();
        const s1 = await makeUser({ school, role: 'student' });
        const s2 = await makeUser({ school, role: 'student' });
        await enroll(s1, classroom);
        await enroll(s2, classroom);
        const teacher = await makeUser({ school, role: 'teacher' });
        const subject = await makeKidsSubject();
        await Schedule.create({
            schoolId: school._id, teacherId: teacher._id, classroomId: classroom._id, subjectId: subject._id,
            dayOfWeek: 1, startTime: '08:00', endTime: '09:00',
        });

        const res = await auth(request(app).post('/api/kids/teacher/grant-stars'), tokenFor(teacher))
            .send({ classroomId: classroom._id.toString(), amount: 2 });
        expect(res.status).toBe(200);
        expect(res.body.count).toBe(2);
    });

    it('rejects a non-positive amount (400)', async () => {
        const { classroom, student } = await setupKidsStudent();
        const teacher = await makeUser({ school, role: 'teacher' });
        const subject = await makeKidsSubject();
        await Schedule.create({
            schoolId: school._id, teacherId: teacher._id, classroomId: classroom._id, subjectId: subject._id,
            dayOfWeek: 1, startTime: '08:00', endTime: '09:00',
        });

        const res = await auth(request(app).post('/api/kids/teacher/grant-stars'), tokenFor(teacher))
            .send({ classroomId: classroom._id.toString(), studentId: student._id.toString(), amount: 0 });
        expect(res.status).toBe(400);
    });

    it('denies a teacher not assigned to the classroom (403)', async () => {
        const { classroom, student } = await setupKidsStudent();
        const teacher = await makeUser({ school, role: 'teacher' });

        const res = await auth(request(app).post('/api/kids/teacher/grant-stars'), tokenFor(teacher))
            .send({ classroomId: classroom._id.toString(), studentId: student._id.toString(), amount: 5 });
        expect(res.status).toBe(403);
    });
});

describe('POST /api/kids/teacher/unlock-next', () => {
    const setupTeacherForClassroom = async (classroom, subject) => {
        const teacher = await makeUser({ school, role: 'teacher' });
        await Schedule.create({
            schoolId: school._id, teacherId: teacher._id, classroomId: classroom._id, subjectId: subject._id,
            dayOfWeek: 1, startTime: '08:00', endTime: '09:00',
        });
        return teacher;
    };

    it('unlocks chapter 2 once chapter 1 is completed', async () => {
        const { classroom, student, token } = await setupKidsStudent();
        const subject = await makeKidsSubject();
        const [ch1] = await makeKidsChapters(subject);
        const teacher = await setupTeacherForClassroom(classroom, subject);

        await auth(request(app).post(`/api/kids/lessons/${ch1._id}/complete`), token);

        const res = await auth(request(app).post('/api/kids/teacher/unlock-next'), tokenFor(teacher))
            .send({ classroomId: classroom._id.toString(), subjectId: subject._id.toString(), studentId: student._id.toString() });
        expect(res.status).toBe(200);
        expect(res.body.count).toBe(1);
    });

    it('409s when everything is already unlocked/completed', async () => {
        const { classroom, student } = await setupKidsStudent();
        const subject = await makeKidsSubject();
        await makeKidsChapters(subject);
        const teacher = await setupTeacherForClassroom(classroom, subject);

        // chapter 1 is unlocked by default (nextIndex 0) — nothing to unlock yet
        const res = await auth(request(app).post('/api/kids/teacher/unlock-next'), tokenFor(teacher))
            .send({ classroomId: classroom._id.toString(), subjectId: subject._id.toString(), studentId: student._id.toString() });
        expect(res.status).toBe(409);
    });

    it('400s without a subjectId', async () => {
        const { classroom } = await setupKidsStudent();
        const subject = await makeKidsSubject();
        const teacher = await setupTeacherForClassroom(classroom, subject);

        const res = await auth(request(app).post('/api/kids/teacher/unlock-next'), tokenFor(teacher))
            .send({ classroomId: classroom._id.toString() });
        expect(res.status).toBe(400);
    });
});
