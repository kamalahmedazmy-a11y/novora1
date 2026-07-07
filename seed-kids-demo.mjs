/* Creates a ready-to-use Novora Kids demo student in the REAL database
   (.env MONGO_URI). Idempotent — safe to run more than once.

   Run:  node seed-kids-demo.mjs
   Then: npm run dev  →  login as  kids.student@novora.demo / Kids123!
*/
import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import connectDB from './server/config/db.js';

const { tenantPlugin } = await import('./server/middleware/tenantMiddleware.js');
const { default: softDeletePlugin } = await import('./server/plugins/softDelete.js');
mongoose.plugin(tenantPlugin);
mongoose.plugin(softDeletePlugin);

const School = (await import('./server/models/School.js')).default;
const User = (await import('./server/models/User.js')).default;
const AcademicYear = (await import('./server/models/AcademicYear.js')).default;
const Classroom = (await import('./server/models/Classroom.js')).default;
const Enrollment = (await import('./server/models/Enrollment.js')).default;
const Subject = (await import('./server/models/Subject.js')).default;
const Chapter = (await import('./server/models/Chapter.js')).default;
const Schedule = (await import('./server/models/Schedule.js')).default;

const EMAIL = 'kids.student@novora.demo';
const TEACHER_EMAIL = 'kids.teacher@novora.demo';
const PASSWORD = 'Kids123!';

const connected = await connectDB();
if (!connected) {
    console.error('Aborting seed: could not connect to MongoDB (see hint above).');
    process.exit(1);
}
console.log('Connected to', mongoose.connection.name);

// 1. School: reuse the first one in the DB (or create a demo school).
let school = await School.findOne().sort({ createdAt: 1 });
if (!school) {
    school = await School.create({ name: 'Novora Demo School', subdomain: 'demo' });
    console.log('Created school:', school.name);
} else {
    console.log('Using existing school:', school.name);
}

// 2. Academic year (active one, or create).
let year = await AcademicYear.findOne({ schoolId: school._id, isActive: true });
if (!year) {
    year = await AcademicYear.findOne({ schoolId: school._id, name: '2026-2027' });
}
if (!year) {
    year = await AcademicYear.create({
        schoolId: school._id, name: '2026-2027',
        startDate: '2026-09-01', endDate: '2027-06-30', isActive: true,
    });
    console.log('Created academic year 2026-2027');
}

// 3. KG classroom — reuse any existing 'KG-A' in this school regardless of
// academic year (avoids creating a duplicate under a mismatched year).
let classroom = await Classroom.findOne({ schoolId: school._id, name: 'KG-A' });
if (!classroom) {
    classroom = await Classroom.create({
        schoolId: school._id, academicYearId: year._id, name: 'KG-A', gradeLevel: 'KG',
    });
    console.log('Created classroom KG-A (gradeLevel KG)');
} else if (classroom.gradeLevel !== 'KG') {
    classroom.gradeLevel = 'KG';
    await classroom.save();
    console.log('Set KG-A gradeLevel to KG');
}
// Enroll under the classroom's own academic year, not whichever one we
// happened to resolve/create above.
year = (await AcademicYear.findById(classroom.academicYearId)) || year;

// 4. The Kids student.
const hash = bcrypt.hashSync(PASSWORD, 10);
let student = await User.findOne({ schoolId: school._id, email: EMAIL });
if (!student) {
    student = await User.create({
        schoolId: school._id, name: 'Nova Kid', email: EMAIL,
        password: hash, role: 'student', isVerified: true, isActive: true,
    });
    console.log('Created student', EMAIL);
} else {
    student.password = hash;
    student.isActive = true;
    student.isVerified = true;
    await student.save();
    console.log('Student already existed — password reset to the demo one');
}

// 5. Active enrollment in the KG classroom.
const enrollment = await Enrollment.findOne({ schoolId: school._id, studentId: student._id, academicYearId: year._id });
if (!enrollment) {
    await Enrollment.create({
        schoolId: school._id, studentId: student._id,
        classroomId: classroom._id, academicYearId: year._id, status: 'active',
    });
    console.log('Enrolled in KG-A');
} else if (String(enrollment.classroomId) !== String(classroom._id) || enrollment.status !== 'active') {
    enrollment.classroomId = classroom._id;
    enrollment.status = 'active';
    await enrollment.save();
    console.log('Moved existing enrollment to KG-A (active)');
}

// 6. Math (Kids) subject + the two lessons (same content as the migration).
let subject = await Subject.findOne({ schoolId: school._id, title: 'Math (Kids)' });
if (!subject) {
    subject = await Subject.create({
        schoolId: school._id, title: 'Math (Kids)',
        description: 'Interactive addition and subtraction lessons for Novora Kids.',
        isActive: true, isKidsSubject: true,
    });
    console.log('Created subject Math (Kids)');
}
// NOTE: this database still has a legacy unique index on chapters.id ALONE
// (in addition to the intended compound subjectId+id one — see the id_1
// index reported by `db.chapters.getIndexes()`). That means chapter `id`
// values must be unique across the WHOLE collection, not just per subject.
// Until that stale index is dropped, pick ids past the current global max
// instead of hardcoding 1/2, so this seed never collides with other
// subjects' chapters.
const existingForSubject = await Chapter.find({ subjectId: subject._id }).sort({ id: 1 });
let nextId = ((await Chapter.find().sort({ id: -1 }).limit(1))[0]?.id || 0) + 1;

const CHAPTER_DEFS = [
    {
        title: 'Addition', order: 1,
        description: 'Drag apples into the basket to practice addition.',
        content: JSON.stringify({
            version: 1, activityType: 'addition',
            instructions: { en: 'Drag apples into the basket!', ar: 'اسحب التفاحات إلى السلة!' },
            config: { imageKey: 'apple', sceneKey: 'tree_basket', operandStart: 4, operandDelta: 3, starsPerStep: 1 },
        }),
    },
    {
        title: 'Subtraction', order: 2,
        description: 'Take apples out of the basket to practice subtraction.',
        content: JSON.stringify({
            version: 1, activityType: 'subtraction',
            instructions: { en: 'Take apples out of the basket!', ar: 'أخرج التفاحات من السلة!' },
            config: { imageKey: 'apple', sceneKey: 'tree_basket', operandStart: 10, operandDelta: -3, starsPerStep: 1 },
        }),
    },
];
for (const def of CHAPTER_DEFS) {
    const exists = existingForSubject.find(c => c.title === def.title);
    if (!exists) {
        await Chapter.create({ subjectId: subject._id, contentType: 'interactive', id: nextId, ...def });
        console.log(`Created chapter: ${def.title} (id ${nextId})`);
        nextId++;
    }
}

// 7. A Kids teacher scheduled on KG-A (for the teacher panel + leaderboard).
let teacher = await User.findOne({ schoolId: school._id, email: TEACHER_EMAIL });
if (!teacher) {
    teacher = await User.create({
        schoolId: school._id, name: 'Kids Teacher', email: TEACHER_EMAIL,
        password: hash, role: 'teacher', isVerified: true, isActive: true,
    });
    console.log('Created teacher', TEACHER_EMAIL);
}
const sched = await Schedule.findOne({ schoolId: school._id, teacherId: teacher._id, classroomId: classroom._id });
if (!sched) {
    await Schedule.create({
        schoolId: school._id, teacherId: teacher._id, classroomId: classroom._id,
        subjectId: subject._id, dayOfWeek: 1, startTime: '08:00', endTime: '09:00', room: 'KG',
    });
    console.log('Scheduled teacher on KG-A');
}

console.log('\n================ DONE ================');
console.log('School   :', school.name, school.subdomain ? `(subdomain: ${school.subdomain})` : '');
console.log('Student  :', EMAIL, '/', PASSWORD, ' → auto-redirects to /kids');
console.log('Teacher  :', TEACHER_EMAIL, '/', PASSWORD, ' → "Novora Kids" tab in the teacher dashboard');
console.log('======================================');
console.log('\n⚠️  Heads up: this database has a stale unique index on chapters.id');
console.log('   (global, not per-subject) alongside the correct subjectId+id one.');
console.log('   It silently blocked the Kids migration\'s chapter inserts earlier —');
console.log('   worth dropping `db.chapters.dropIndex("id_1")` in Atlas when convenient.');

await mongoose.disconnect();
