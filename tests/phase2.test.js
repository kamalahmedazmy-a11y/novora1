import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../server/app.js';
import { makeSchool, makeUser, tokenFor } from './helpers.js';
import mongoose from 'mongoose';
import Classroom from '../server/models/Classroom.js';
import Enrollment from '../server/models/Enrollment.js';
import Bus from '../server/models/Bus.js';
import BusRoute from '../server/models/BusRoute.js';
import BusStudent from '../server/models/BusStudent.js';
import BusRide from '../server/models/BusRide.js';

const bearer = (t) => ({ Authorization: `Bearer ${t}` });

// ---- 2.1 Homework + attachment (teacher -> student) --------------------
describe('2.1 homework with attachment (teacher → student)', () => {
    it('teacher uploads a file, posts homework, student sees & downloads it', async () => {
        const school = await makeSchool();
        const teacher = await makeUser({ school, role: 'teacher' });
        const student = await makeUser({ school, role: 'student' });
        const yearId = new mongoose.Types.ObjectId();
        const classroom = await Classroom.create({ schoolId: school._id, academicYearId: yearId, name: 'C-1' });
        await Enrollment.create({ schoolId: school._id, studentId: student._id, classroomId: classroom._id, academicYearId: yearId, status: 'active' });

        const tt = tokenFor(teacher);

        // upload a file as the teacher
        const up = await request(app).post('/api/files/upload').set(bearer(tt))
            .field('context', 'homework')
            .attach('file', Buffer.from('worksheet contents'), 'worksheet.txt');
        expect(up.status).toBe(201);
        expect(up.body._id).toBeTruthy();

        // create homework linking the attachment
        const hw = await request(app).post('/api/homework').set(bearer(tt))
            .send({ classroomId: classroom._id, title: 'Chapter 1 exercises', description: 'do them', attachmentId: up.body._id });
        expect(hw.status).toBe(201);
        expect(String(hw.body.attachmentId)).toBe(String(up.body._id));

        // student sees the homework with a populated attachment name
        const list = await request(app).get('/api/homework').set(bearer(tokenFor(student)));
        expect(list.status).toBe(200);
        const items = Array.isArray(list.body) ? list.body : list.body.items;
        const found = items.find((h) => h.title === 'Chapter 1 exercises');
        expect(found).toBeTruthy();
        expect(found.attachmentId?.originalName).toBe('worksheet.txt');

        // and can download the file
        const dl = await request(app).get(`/api/files/${up.body._id}/download`).set(bearer(tokenFor(student)));
        expect(dl.status).toBe(200);
        expect(dl.text).toContain('worksheet contents');
    });
});

// ---- 2.5 Bus management (admin) ---------------------------------------
describe('2.5 admin builds a full bus line', () => {
    it('creates bus → route → adds a student stop', async () => {
        const school = await makeSchool();
        const admin = await makeUser({ school, role: 'school_admin' });
        const supervisor = await makeUser({ school, role: 'bus_supervisor' });
        const student = await makeUser({ school, role: 'student' });
        const at = tokenFor(admin);

        const bus = await request(app).post('/api/bus/buses').set(bearer(at))
            .send({ busNumber: 'B1', plate: 'XYZ-1', capacity: 30 });
        expect(bus.status).toBe(201);

        const route = await request(app).post('/api/bus/routes').set(bearer(at))
            .send({ busId: bus.body._id, name: 'North Route', supervisorId: supervisor._id, notifyLeadMinutes: 10 });
        expect(route.status).toBe(201);

        const stop = await request(app).post(`/api/bus/routes/${route.body._id}/students`).set(bearer(at))
            .send({ studentId: student._id, stopOrder: 1, homeAddress: '1 Main St' });
        expect(stop.status).toBe(201);

        const routes = await request(app).get('/api/bus/routes').set(bearer(at));
        expect(routes.status).toBe(200);
        expect(routes.body.some((r) => r.name === 'North Route')).toBe(true);
    });
});

// ---- 2.6 Parent cancels tomorrow's ride --------------------------------
describe('2.6 parent cancels tomorrow ride', () => {
    it('marks the child not riding for tomorrow', async () => {
        const school = await makeSchool();
        const student = await makeUser({ school, role: 'student' });
        const parent = await makeUser({ school, role: 'parent', parentOf: [student._id] });
        const supervisor = await makeUser({ school, role: 'bus_supervisor' });
        const bus = await Bus.create({ schoolId: school._id, busNumber: 'B2', plate: 'P-2', capacity: 20 });
        const route = await BusRoute.create({ schoolId: school._id, busId: bus._id, name: 'R', supervisorId: supervisor._id, notifyLeadMinutes: 5 });
        await BusStudent.create({ schoolId: school._id, routeId: route._id, studentId: student._id, stopOrder: 1, homeAddress: 'x' });

        const res = await request(app).post('/api/bus/absence').set(bearer(tokenFor(parent)))
            .send({ studentId: student._id });
        expect(res.status).toBe(200);
        expect(res.body.ok).toBe(true);

        const ride = await BusRide.findOne({ schoolId: school._id, studentId: student._id }).setOptions({ withDeleted: true });
        expect(ride).not.toBeNull();
        expect(ride.willRide).toBe(false);
    });

    it('rejects cancelling for a child that is not the parent\'s', async () => {
        const school = await makeSchool();
        const otherStudent = await makeUser({ school, role: 'student' });
        const parent = await makeUser({ school, role: 'parent', parentOf: [] });
        const res = await request(app).post('/api/bus/absence').set(bearer(tokenFor(parent)))
            .send({ studentId: otherStudent._id });
        expect(res.status).toBe(403);
    });
});

// ---- 2.7 School settings ----------------------------------------------
describe('2.7 school settings', () => {
    it('admin reads and updates settings', async () => {
        const school = await makeSchool();
        const admin = await makeUser({ school, role: 'school_admin' });
        const at = tokenFor(admin);

        const get1 = await request(app).get('/api/school/settings').set(bearer(at));
        expect(get1.status).toBe(200);
        expect(get1.body.settings).toBeTruthy();

        const patch = await request(app).patch('/api/school/settings').set(bearer(at))
            .send({ name: 'Renamed School', academicYearLabel: '2026/2027', bellTimes: [{ label: 'First', time: '08:00' }] });
        expect(patch.status).toBe(200);

        const get2 = await request(app).get('/api/school/settings').set(bearer(at));
        expect(get2.body.name).toBe('Renamed School');
        expect(get2.body.settings.academicYearLabel).toBe('2026/2027');
        expect(get2.body.settings.bellTimes[0].time).toBe('08:00');
    });
});

// ---- 2.2 Message with attachment --------------------------------------
describe('2.2 message with attachment', () => {
    it('sends a message with an attachment the other side can see & download', async () => {
        const school = await makeSchool();
        const admin = await makeUser({ school, role: 'school_admin' });
        const parent = await makeUser({ school, role: 'parent' });
        const at = tokenFor(admin);

        const up = await request(app).post('/api/files/upload').set(bearer(at))
            .field('context', 'message')
            .attach('file', Buffer.from('permission slip'), 'slip.pdf');
        expect(up.status).toBe(201);

        const send = await request(app).post('/api/messages').set(bearer(at))
            .send({ toId: parent._id, body: 'Please sign', attachmentId: up.body._id });
        expect(send.status).toBe(201);

        const thread = await request(app).get(`/api/messages/${admin._id}`).set(bearer(tokenFor(parent)));
        expect(thread.status).toBe(200);
        const msgs = Array.isArray(thread.body) ? thread.body : thread.body.items;
        const withAtt = msgs.find((m) => m.attachmentId);
        expect(withAtt).toBeTruthy();
        expect(withAtt.attachmentId.originalName).toBe('slip.pdf');

        const dl = await request(app).get(`/api/files/${up.body._id}/download`).set(bearer(tokenFor(parent)));
        expect(dl.status).toBe(200);
    });
});

// ---- 2.4 Legacy messaging routes removed ------------------------------
describe('2.4 legacy /api/dashboard/messages removed', () => {
    it('returns 404 for the old admin↔parent message endpoints', async () => {
        const school = await makeSchool();
        const admin = await makeUser({ school, role: 'school_admin' });
        const at = tokenFor(admin);
        const res = await request(app).get('/api/dashboard/messages').set(bearer(at));
        expect(res.status).toBe(404);
    });
});
