import { describe, it, expect } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import app from '../server/app.js';
import { makeSchool, makeUser, tokenFor } from './helpers.js';
import School from '../server/models/School.js';
import Subscription from '../server/models/Subscription.js';
import Subject from '../server/models/Subject.js';
import Classroom from '../server/models/Classroom.js';
import Schedule from '../server/models/Schedule.js';

const bearer = (t) => ({ Authorization: `Bearer ${t}` });

// ---- 4.1 Billing / subscriptions --------------------------------------
describe('4.1 billing & subscriptions', () => {
    it('exposes the plan catalog', async () => {
        const school = await makeSchool();
        const admin = await makeUser({ school, role: 'school_admin' });
        const res = await request(app).get('/api/billing/plans').set(bearer(tokenFor(admin)));
        expect(res.status).toBe(200);
        expect(res.body.free).toBeTruthy();
        expect(res.body.basic.priceMonthly).toBe(29);
        expect(res.body.premium.priceMonthly).toBe(99);
    });

    it('lazily creates a free subscription then upgrades and cancels', async () => {
        const school = await makeSchool();
        const admin = await makeUser({ school, role: 'school_admin' });
        const t = tokenFor(admin);

        const sub0 = await request(app).get('/api/billing/subscription').set(bearer(t));
        expect(sub0.status).toBe(200);
        expect(sub0.body.plan).toBe('free');

        const up = await request(app).post('/api/billing/subscribe').set(bearer(t)).send({ plan: 'basic' });
        expect(up.status).toBe(200);
        const school1 = await School.findById(school._id);
        expect(school1.subscriptionPlan).toBe('basic');

        const cancel = await request(app).post('/api/billing/cancel').set(bearer(t));
        expect(cancel.status).toBe(200);
        const sub = await Subscription.findOne({ schoolId: school._id });
        expect(sub.status).toBe('canceled');
    });

    it('a school_admin cannot bill for another school', async () => {
        const school = await makeSchool();
        const other = await makeSchool();
        const admin = await makeUser({ school, role: 'school_admin' });
        const res = await request(app).post('/api/billing/subscribe').set(bearer(tokenFor(admin)))
            .send({ plan: 'basic', schoolId: other._id });
        expect(res.status).toBe(403);
    });

    it('processes webhook events idempotently', async () => {
        const school = await makeSchool();
        await Subscription.create({ schoolId: school._id, plan: 'basic', status: 'active', priceMonthly: 29 });

        const fail = await request(app).post('/api/billing/webhook')
            .send({ type: 'invoice.payment_failed', schoolId: String(school._id) });
        expect(fail.status).toBe(200);
        expect((await Subscription.findOne({ schoolId: school._id })).status).toBe('past_due');

        const paid = await request(app).post('/api/billing/webhook')
            .send({ type: 'invoice.paid', schoolId: String(school._id) });
        expect(paid.status).toBe(200);
        const sub = await Subscription.findOne({ schoolId: school._id });
        expect(sub.status).toBe('active');
        expect(sub.currentPeriodEnd).toBeTruthy();
    });
});

// ---- 4.2 Plan gating ---------------------------------------------------
describe('4.2 feature gating by plan', () => {
    async function teacherInPlan(plan) {
        const school = await makeSchool({ subscriptionPlan: plan });
        const teacher = await makeUser({ school, role: 'teacher' });
        const subject = await Subject.create({ schoolId: school._id, title: 'Math' });
        const classroom = await Classroom.create({ schoolId: school._id, academicYearId: new mongoose.Types.ObjectId(), name: 'C1' });
        await Schedule.create({ schoolId: school._id, teacherId: teacher._id, classroomId: classroom._id, subjectId: subject._id, dayOfWeek: 1, startTime: '08:00', endTime: '09:00' });
        return { token: tokenFor(teacher), subjectId: subject._id, classroomId: classroom._id };
    }
    const examBody = (subjectId, classroomId) => ({
        subjectId, classroomId, title: 'Quiz',
        questions: [{ text: '1+1?', options: ['1', '2'], correctAnswer: 1 }],
    });

    it('blocks exam creation on the free plan (403)', async () => {
        const { token, subjectId, classroomId } = await teacherInPlan('free');
        const res = await request(app).post('/api/teacher/exams').set(bearer(token)).send(examBody(subjectId, classroomId));
        expect(res.status).toBe(403);
        expect(res.body.message).toMatch(/higher plan/i);
    });

    it('allows exam creation on the basic plan', async () => {
        const { token, subjectId, classroomId } = await teacherInPlan('basic');
        const res = await request(app).post('/api/teacher/exams').set(bearer(token)).send(examBody(subjectId, classroomId));
        expect(res.status).toBe(201);
    });
});

// ---- 4.6 Analytics -----------------------------------------------------
describe('4.6 analytics & export', () => {
    it('returns a KPI summary for the school', async () => {
        const school = await makeSchool();
        const admin = await makeUser({ school, role: 'school_admin' });
        const res = await request(app).get('/api/analytics/summary').set(bearer(tokenFor(admin)));
        expect(res.status).toBe(200);
        expect(res.body.attendance).toHaveProperty('rate');
        expect(res.body.exams).toHaveProperty('averageScore');
        expect(res.body.finance).toHaveProperty('outstanding');
    });

    it('exports an Excel report', async () => {
        const school = await makeSchool();
        const admin = await makeUser({ school, role: 'school_admin' });
        const res = await request(app).get('/api/analytics/export.xlsx').set(bearer(tokenFor(admin)));
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toMatch(/spreadsheet/);
    });
});

// ---- 4.4 Super admin overview -----------------------------------------
describe('4.4 super admin overview (MRR)', () => {
    it('reports MRR and school/user counts', async () => {
        const superAdmin = await makeUser({ school: null, role: 'super_admin' });
        const s1 = await makeSchool();
        const s2 = await makeSchool();
        await Subscription.create({ schoolId: s1._id, plan: 'basic', status: 'active', priceMonthly: 29 });
        await Subscription.create({ schoolId: s2._id, plan: 'premium', status: 'active', priceMonthly: 99 });

        const res = await request(app).get('/api/admin/overview').set(bearer(tokenFor(superAdmin)));
        expect(res.status).toBe(200);
        expect(res.body.revenue.mrr).toBe(128); // 29 + 99
        expect(res.body.schools.total).toBeGreaterThanOrEqual(2);
    });
});
